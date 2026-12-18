import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import { searchPublishedRecipesFts } from "@/db/fts";
import { ensureProfileForUser, type ViewerProfile } from "@/features/profiles/service";
import {
  createRecipeDraft,
  getOwnedRecipeForEdit,
  publishRecipe,
  softDeleteRecipe,
  unpublishRecipe,
  updateRecipe,
} from "@/features/recipes/service";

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

describe("Recipe Management Lifecycle D1 Integration (D05)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;
  let memberA: ViewerProfile;
  let memberB: ViewerProfile;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d5-test-"));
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

    await db.insert(schema.categories).values([
      { id: "cat-active", name: "Malaysian", slug: "malaysian", type: "cuisine", isActive: 1 },
      { id: "cat-archived", name: "Archived Tag", slug: "archived", type: "tag", isActive: 0 },
    ]);
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("supports draft creation, reordering, cover-gated publication, editing, FTS5 sync, and unpublish/delete (REC-01..07)", async () => {
    const d1 = proxy.env.DB;
    const db = createDb(d1);

    // Reject archived category assignment (FR-06)
    const archivedAttempt = await createRecipeDraft(d1, memberA, {
      title: "Archived Cat Test",
      categoryIds: ["cat-archived"],
    });
    expect(archivedAttempt.ok).toBe(false);

    // REC-01: Create incomplete draft
    const created = await createRecipeDraft(d1, memberA, {
      title: "Kari Ayam",
      description: "Warm spiced chicken curry.",
      prepTime: 15,
      cookTime: 30,
      servings: 4,
      difficulty: "medium",
      categoryIds: ["cat-active"],
      ingredients: [
        { name: "Chicken", quantity: 500, unit: "g", isOptional: false },
        { name: "Coconut Milk", quantity: 200, unit: "ml", isOptional: false },
      ],
      steps: [
        { instruction: "Saute curry paste.", durationSeconds: 300 },
        { instruction: "Simmer chicken with coconut milk.", durationSeconds: 1200 },
      ],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // REC-03: Publishing without cover image is rejected
    const noCoverPub = await publishRecipe(d1, memberA, created.data.id, created.data.version);
    expect(noCoverPub.ok).toBe(false);
    if (!noCoverPub.ok) {
      expect(noCoverPub.code).toBe("MISSING_COVER_IMAGE");
    }

    // Attach cover image metadata (D06 will upload to R2 + insert this row)
    await db.insert(schema.recipeImages).values({
      id: "img-kari-cover",
      recipeId: created.data.id,
      objectKey: "u-a/kari/cover.webp",
      imageType: "cover",
      altText: "Kari Ayam",
      mimeType: "image/webp",
      sizeBytes: 150000,
      width: 1200,
      height: 900,
    });

    // REC-04: Publish valid recipe with cover -> searchable in FTS5
    const published = await publishRecipe(d1, memberA, created.data.id, created.data.version);
    expect(published.ok).toBe(true);
    if (!published.ok) return;

    const hits = await searchPublishedRecipesFts(d1, "coconut milk");
    expect(hits.map((h) => h.id)).toContain(created.data.id);

    // REC-02 & REC-05: Edit published recipe (reorder ingredients + update title -> FTS5 synced)
    const edited = await updateRecipe(d1, memberA, created.data.id, published.data.version, {
      title: "Sabah Kari Ayam",
      description: "Warm spiced chicken curry with lemongrass.",
      prepTime: 15,
      cookTime: 30,
      servings: 4,
      difficulty: "medium",
      categoryIds: ["cat-active"],
      ingredients: [
        { name: "Coconut Milk", quantity: 200, unit: "ml", isOptional: false },
        { name: "Chicken", quantity: 500, unit: "g", isOptional: false },
        { name: "Lemongrass", quantity: 2, unit: "stalks", isOptional: false },
      ],
      steps: [
        { instruction: "Simmer chicken with coconut milk.", durationSeconds: 1200 },
        { instruction: "Saute curry paste.", durationSeconds: 300 },
      ],
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;

    const reloaded = await getOwnedRecipeForEdit(db, memberA, created.data.id);
    expect(reloaded?.ingredients.map((i) => i.name)).toEqual([
      "Coconut Milk",
      "Chicken",
      "Lemongrass",
    ]);
    expect(reloaded?.steps[0]?.instruction).toBe("Simmer chicken with coconut milk.");

    const updatedHits = await searchPublishedRecipesFts(d1, "lemongrass");
    expect(updatedHits.map((h) => h.id)).toContain(created.data.id);

    // REC-06: Stale version rejected with ZERO partial child writes
    const staleEdit = await updateRecipe(d1, memberA, created.data.id, published.data.version, {
      title: "Stale Overwrite",
      prepTime: 5,
      cookTime: 5,
      servings: 1,
      difficulty: "easy",
      categoryIds: ["cat-active"],
      ingredients: [{ name: "Salt", isOptional: false }],
      steps: [{ instruction: "Bad overwrite." }],
    });
    expect(staleEdit.ok).toBe(false);
    if (!staleEdit.ok) {
      expect(staleEdit.code).toBe("VERSION_CONFLICT");
    }
    const afterStale = await getOwnedRecipeForEdit(db, memberA, created.data.id);
    expect(afterStale?.title).toBe("Sabah Kari Ayam");
    expect(afterStale?.ingredients).toHaveLength(3);

    // SEC-02: Member B cannot view draft/edit/unpublish/delete Member A's recipe
    expect(await getOwnedRecipeForEdit(db, memberB, created.data.id)).toBeNull();
    const crossEdit = await updateRecipe(d1, memberB, created.data.id, edited.data.version, {
      title: "Hijacked",
    });
    expect(crossEdit.ok).toBe(false);
    if (!crossEdit.ok) expect(crossEdit.code).toBe("FORBIDDEN");

    // REC-07: Unpublish removes from FTS5
    const unpub = await unpublishRecipe(d1, memberA, created.data.id, edited.data.version);
    expect(unpub.ok).toBe(true);
    if (!unpub.ok) return;
    expect(await searchPublishedRecipesFts(d1, "lemongrass")).toHaveLength(0);

    // MOD-05: Moderator-hidden recipe cannot be edited or republished by author
    await db
      .update(schema.recipes)
      .set({ status: "hidden" })
      .where(eq(schema.recipes.id, created.data.id));
    const hiddenEdit = await updateRecipe(d1, memberA, created.data.id, unpub.data.version, {
      title: "Bypass Attempt",
    });
    expect(hiddenEdit.ok).toBe(false);
    if (!hiddenEdit.ok) expect(hiddenEdit.code).toBe("HIDDEN_BY_MODERATION");

    const hiddenPub = await publishRecipe(d1, memberA, created.data.id, unpub.data.version);
    expect(hiddenPub.ok).toBe(false);
    if (!hiddenPub.ok) expect(hiddenPub.code).toBe("HIDDEN_BY_MODERATION");

    // Restore to draft then soft-delete
    await db
      .update(schema.recipes)
      .set({ status: "draft" })
      .where(eq(schema.recipes.id, created.data.id));
    const deleted = await softDeleteRecipe(d1, memberA, created.data.id, unpub.data.version);
    expect(deleted.ok).toBe(true);
    expect(await getOwnedRecipeForEdit(db, memberA, created.data.id)).toBeNull();
  });
});
