import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { createDb, schema } from "@/db/client";
import { buildFtsUpsertStatements } from "@/db/fts";
import {
  explorePublishedRecipes,
  getHomepageData,
  getPublishedRecipeBySlug,
  listPublicCategoriesWithCounts,
} from "@/features/discovery/service";

const MIGRATIONS_DIR = path.resolve(import.meta.dirname, "../../drizzle/migrations");

function splitMigrationStatements(sqlContent: string): string[] {
  return sqlContent
    .split("--> statement-breakpoint")
    .map((chunk) =>
      chunk
        .split("\n")
        .filter((line) => !line.trim().startsWith("--"))
        .join("\n")
        .trim(),
    )
    .filter((stmt) => stmt.length > 0);
}

describe("Public Discovery & FTS5 Search D1 Integration (D07)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d7-test-"));
    process.env.XDG_CONFIG_HOME = path.join(persistDir, "xdg");

    proxy = await getPlatformProxy<Env>({
      configPath: path.resolve(import.meta.dirname, "../../wrangler.jsonc"),
      persist: { path: persistDir },
    });

    const d1 = proxy.env.DB;
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    for (const file of migrationFiles) {
      const sqlContent = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      for (const stmt of splitMigrationStatements(sqlContent)) {
        await d1.prepare(stmt).run();
      }
    }

    const db = createDb(d1);
    await db.insert(schema.user).values([
      { id: "u-active", name: "Sarah", email: "sarah@test.local", emailVerified: true },
      { id: "u-susp", name: "Suspended", email: "susp@test.local", emailVerified: true },
    ]);
    await db.insert(schema.profiles).values([
      {
        userId: "u-active",
        username: "sarah",
        displayName: "Sarah's Kitchen",
        role: "member",
        status: "active",
      },
      {
        userId: "u-susp",
        username: "susp",
        displayName: "Suspended Cook",
        role: "member",
        status: "suspended",
      },
    ]);
    await db.insert(schema.categories).values([
      { id: "cat-my", name: "Malaysian", slug: "malaysian", type: "cuisine", isActive: 1 },
      { id: "cat-sabah", name: "Sabah", slug: "sabah", type: "cuisine", isActive: 1 },
    ]);
    await db.insert(schema.ingredients).values([
      { id: "ing-1", name: "Chicken", normalizedName: "chicken" },
      { id: "ing-2", name: "Mackerel", normalizedName: "mackerel" },
    ]);

    await db.insert(schema.recipes).values([
      {
        id: "r-1",
        authorId: "u-active",
        title: "Ayam Masak Kicap",
        slug: "ayam-masak-kicap",
        description: "Sweet soy braised chicken.",
        prepTime: 10,
        cookTime: 20,
        servings: 2,
        difficulty: "easy",
        language: "en",
        status: "published",
        publishedAt: 1765324800,
      },
      {
        id: "r-2",
        authorId: "u-active",
        title: "Traditional Hinava",
        slug: "traditional-hinava",
        description: "Sabah lime-cured mackerel salad.",
        prepTime: 20,
        cookTime: 0,
        servings: 4,
        difficulty: "medium",
        language: "en",
        status: "published",
        publishedAt: 1765328400,
      },
      {
        id: "r-draft",
        authorId: "u-active",
        title: "Secret Draft Chicken",
        slug: "secret-draft-chicken",
        description: "Draft only.",
        prepTime: 5,
        cookTime: 5,
        servings: 1,
        difficulty: "easy",
        language: "en",
        status: "draft",
      },
      {
        id: "r-hidden",
        authorId: "u-active",
        title: "Hidden Chicken",
        slug: "hidden-chicken",
        description: "Moderated hidden.",
        prepTime: 5,
        cookTime: 5,
        servings: 1,
        difficulty: "easy",
        language: "en",
        status: "hidden",
        publishedAt: 1765320000,
      },
      {
        id: "r-susp-author",
        authorId: "u-susp",
        title: "Suspended Author Chicken",
        slug: "suspended-author-chicken",
        description: "Author suspended.",
        prepTime: 5,
        cookTime: 5,
        servings: 1,
        difficulty: "easy",
        language: "en",
        status: "published",
        publishedAt: 1765321000,
      },
    ]);

    await db.insert(schema.recipeCategories).values([
      { recipeId: "r-1", categoryId: "cat-my" },
      { recipeId: "r-2", categoryId: "cat-sabah" },
    ]);
    await db.insert(schema.recipeIngredients).values([
      {
        id: "ri-1",
        recipeId: "r-1",
        ingredientId: "ing-1",
        quantity: 300,
        unit: "g",
        sortOrder: 0,
      },
      {
        id: "ri-2",
        recipeId: "r-2",
        ingredientId: "ing-2",
        quantity: 400,
        unit: "g",
        sortOrder: 0,
      },
    ]);
    await db.insert(schema.recipeSteps).values([
      { id: "rs-1", recipeId: "r-1", stepNumber: 1, instruction: "Braise chicken." },
      { id: "rs-2", recipeId: "r-2", stepNumber: 1, instruction: "Cure mackerel in lime." },
    ]);

    // Intentionally insert ALL recipes into FTS5 (even draft/hidden/suspended) to prove DISC-06!
    await d1.batch([
      ...buildFtsUpsertStatements(d1, {
        recipeId: "r-1",
        title: "Ayam Masak Kicap",
        description: "Sweet soy braised chicken.",
        ingredientNames: ["Chicken"],
      }),
      ...buildFtsUpsertStatements(d1, {
        recipeId: "r-2",
        title: "Traditional Hinava",
        description: "Sabah lime-cured mackerel salad.",
        ingredientNames: ["Mackerel"],
      }),
      ...buildFtsUpsertStatements(d1, {
        recipeId: "r-draft",
        title: "Secret Draft Chicken",
        description: "Draft only.",
        ingredientNames: ["Chicken"],
      }),
      ...buildFtsUpsertStatements(d1, {
        recipeId: "r-hidden",
        title: "Hidden Chicken",
        description: "Moderated hidden.",
        ingredientNames: ["Chicken"],
      }),
      ...buildFtsUpsertStatements(d1, {
        recipeId: "r-susp-author",
        title: "Suspended Author Chicken",
        description: "Author suspended.",
        ingredientNames: ["Chicken"],
      }),
    ]);
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("returns only published recipes from active authors across homepage, search, filters, pagination, and detail (DISC-01..06)", async () => {
    const d1 = proxy.env.DB;

    // Homepage only shows the 2 published recipes from active author
    const home = await getHomepageData(d1);
    expect(home.latestRecipes.map((r) => r.slug)).toEqual([
      "traditional-hinava",
      "ayam-masak-kicap",
    ]);

    // DISC-02 & DISC-06: Search for "chicken" returns ONLY r-1 (never draft, hidden, or suspended author!)
    const searchRes = await explorePublishedRecipes(d1, { q: "chicken", sort: "relevance" });
    expect(searchRes.total).toBe(1);
    expect(searchRes.items.map((r) => r.slug)).toEqual(["ayam-masak-kicap"]);

    // DISC-03: Combined category + difficulty + maxTime filters
    const filtered = await explorePublishedRecipes(d1, {
      category: "sabah",
      difficulty: "medium",
      maxTime: 25,
    });
    expect(filtered.total).toBe(1);
    expect(filtered.items[0]?.slug).toBe("traditional-hinava");

    // DISC-04: Malformed FTS5 input returns empty safely without throwing
    const malformed = await explorePublishedRecipes(d1, { q: '*** "" ()' });
    expect(malformed.total).toBe(0);
    expect(malformed.items).toEqual([]);

    // DISC-05: Stable pagination with pageSize = 1
    const page1 = await explorePublishedRecipes(d1, { page: 1, pageSize: 1 });
    const page2 = await explorePublishedRecipes(d1, { page: 2, pageSize: 1 });
    expect(page1.totalPages).toBe(2);
    expect(page1.items[0]?.slug).toBe("traditional-hinava");
    expect(page2.items[0]?.slug).toBe("ayam-masak-kicap");

    // DISC-01 & DISC-06: Detail page returns published recipe, returns null for draft/hidden/suspended
    const detail = await getPublishedRecipeBySlug(d1, "ayam-masak-kicap");
    expect(detail?.title).toBe("Ayam Masak Kicap");
    expect(detail?.ingredients).toHaveLength(1);
    expect(detail?.steps).toHaveLength(1);
    expect(await getPublishedRecipeBySlug(d1, "secret-draft-chicken")).toBeNull();
    expect(await getPublishedRecipeBySlug(d1, "hidden-chicken")).toBeNull();
    expect(await getPublishedRecipeBySlug(d1, "suspended-author-chicken")).toBeNull();

    // Category counts only count published recipes from active authors
    const cats = await listPublicCategoriesWithCounts(d1);
    expect(cats.find((c) => c.slug === "malaysian")?.recipeCount).toBe(1);
    expect(cats.find((c) => c.slug === "sabah")?.recipeCount).toBe(1);
  });
});
