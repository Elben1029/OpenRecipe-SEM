import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import { ensureProfileForUser, type ViewerProfile } from "@/features/profiles/service";
import {
  isRecipeSavedByUser,
  listCookbookRecipes,
  removeRecipeFromCookbook,
  saveRecipeToCookbook,
} from "@/features/cookbook/service";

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

describe("Personal Cookbook D1 Integration (D08)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;
  let memberA: ViewerProfile;
  let memberB: ViewerProfile;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d8-test-"));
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
      { id: "u-a", name: "Member A", email: "a@test.local", emailVerified: true },
      { id: "u-b", name: "Member B", email: "b@test.local", emailVerified: true },
    ]);
    memberA = await ensureProfileForUser(db, {
      id: "u-a",
      name: "Member A",
      email: "a@test.local",
    });
    memberB = await ensureProfileForUser(db, {
      id: "u-b",
      name: "Member B",
      email: "b@test.local",
    });

    await db.insert(schema.recipes).values([
      {
        id: "r-pub",
        authorId: "u-a",
        title: "Teriyaki Chicken",
        slug: "teriyaki-chicken",
        description: "Glazed chicken.",
        status: "published",
        publishedAt: 1765324800,
      },
      {
        id: "r-draft",
        authorId: "u-a",
        title: "Private Draft",
        slug: "private-draft",
        status: "draft",
      },
    ]);
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("enforces idempotent saves, private isolation, safe removal, and hidden-recipe exclusion (BOOK-01..04)", async () => {
    const d1 = proxy.env.DB;
    const db = createDb(d1);

    // Draft recipe cannot be bookmarked
    expect((await saveRecipeToCookbook(d1, memberA, "r-draft")).ok).toBe(false);

    // BOOK-01: Saving same recipe twice is idempotent
    expect(await saveRecipeToCookbook(d1, memberA, "r-pub")).toEqual({ ok: true, saved: true });
    expect(await saveRecipeToCookbook(d1, memberA, "r-pub")).toEqual({ ok: true, saved: true });
    expect(await isRecipeSavedByUser(d1, memberA.userId, "r-pub")).toBe(true);

    const aList = await listCookbookRecipes(d1, memberA);
    expect(aList).toHaveLength(1);
    expect(aList[0]?.slug).toBe("teriyaki-chicken");

    // Search within cookbook
    expect(await listCookbookRecipes(d1, memberA, "teriyaki")).toHaveLength(1);
    expect(await listCookbookRecipes(d1, memberA, "pasta")).toHaveLength(0);

    // BOOK-03: Member B sees empty cookbook and cannot remove Member A's bookmark
    expect(await listCookbookRecipes(d1, memberB)).toHaveLength(0);
    await removeRecipeFromCookbook(d1, memberB, "r-pub");
    expect(await isRecipeSavedByUser(d1, memberA.userId, "r-pub")).toBe(true);

    // BOOK-04: Hiding a saved recipe immediately excludes it from Member A's cookbook
    await db.update(schema.recipes).set({ status: "hidden" }).where(eq(schema.recipes.id, "r-pub"));
    expect(await listCookbookRecipes(d1, memberA)).toHaveLength(0);

    // Restore published, then BOOK-02: removing bookmark leaves recipe intact
    await db
      .update(schema.recipes)
      .set({ status: "published" })
      .where(eq(schema.recipes.id, "r-pub"));
    expect(await removeRecipeFromCookbook(d1, memberA, "r-pub")).toEqual({
      ok: true,
      saved: false,
    });
    expect(await listCookbookRecipes(d1, memberA)).toHaveLength(0);
    const stillExists = await db
      .select({ id: schema.recipes.id })
      .from(schema.recipes)
      .where(eq(schema.recipes.id, "r-pub"));
    expect(stillExists).toHaveLength(1);
  });
});
