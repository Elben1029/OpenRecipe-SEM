import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import {
  buildFtsDeleteStatement,
  buildFtsUpsertStatements,
  searchPublishedRecipesFts,
} from "@/db/fts";
import { deleteR2Object, enqueueStorageCleanup, getR2Object, putR2Object } from "@/lib/storage";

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

describe("Cloudflare D1 & R2 Foundation Integration", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d2-test-"));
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
      const statements = splitMigrationStatements(sqlContent);
      for (const stmt of statements) {
        await d1.prepare(stmt).run();
      }
    }

    // Seed baseline identities & categories for tests
    const db = createDb(d1);
    await db.insert(schema.user).values([
      { id: "u-member", name: "Sarah", email: "sarah@test.local", emailVerified: true },
      { id: "u-admin", name: "Admin", email: "admin@test.local", emailVerified: true },
    ]);
    await db.insert(schema.profiles).values([
      { userId: "u-member", username: "sarah", displayName: "Sarah's Kitchen", role: "member" },
      { userId: "u-admin", username: "admin", displayName: "Moderator", role: "admin" },
    ]);
    await db.insert(schema.categories).values({
      id: "cat-malaysian",
      name: "Malaysian",
      slug: "malaysian",
      type: "cuisine",
    });
    await db.insert(schema.ingredients).values([
      { id: "ing-chicken", name: "Chicken", normalizedName: "chicken" },
      { id: "ing-soy", name: "Sweet Soy Sauce", normalizedName: "sweet soy sauce" },
    ]);
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("enforces unique constraints, CHECK constraints, partial cover uniqueness, and same-recipe step FK", async () => {
    const d1 = proxy.env.DB;
    const db = createDb(d1);

    // Duplicate username rejected (DB-01)
    await expect(
      db.insert(schema.profiles).values({
        userId: "u-admin",
        username: "sarah",
        displayName: "Duplicate",
      }),
    ).rejects.toThrow();

    // Create two recipes
    await db.insert(schema.recipes).values([
      {
        id: "rec-a",
        authorId: "u-member",
        title: "Ayam Masak Kicap",
        slug: "ayam-masak-kicap",
        description: "Sweet soy braised chicken",
        servings: 2,
        prepTime: 10,
        cookTime: 20,
        difficulty: "easy",
        status: "published",
        publishedAt: 1765324800,
      },
      {
        id: "rec-b",
        authorId: "u-member",
        title: "Draft Soup",
        slug: "draft-soup",
        status: "draft",
      },
    ]);

    // Duplicate slug rejected (DB-01)
    await expect(
      db.insert(schema.recipes).values({
        id: "rec-dup",
        authorId: "u-member",
        title: "Dup",
        slug: "ayam-masak-kicap",
      }),
    ).rejects.toThrow();

    // Invalid enum & range rejected (DB-02)
    await expect(
      d1
        .prepare(
          "INSERT INTO recipes (id, author_id, title, slug, servings) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("rec-bad-servings", "u-member", "Bad", "bad-servings", 0)
        .run(),
    ).rejects.toThrow();

    await expect(
      d1
        .prepare("INSERT INTO recipes (id, author_id, title, slug, status) VALUES (?, ?, ?, ?, ?)")
        .bind("rec-bad-status", "u-member", "Bad", "bad-status", "archived")
        .run(),
    ).rejects.toThrow();

    // Steps for Recipe A and Recipe B
    await db.insert(schema.recipeSteps).values([
      { id: "step-a-1", recipeId: "rec-a", stepNumber: 1, instruction: "Prepare chicken." },
      { id: "step-b-1", recipeId: "rec-b", stepNumber: 1, instruction: "Boil broth." },
    ]);

    // Partial unique index: one cover per recipe allowed, second cover rejected, gallery allowed
    await db.insert(schema.recipeImages).values({
      id: "img-a-cover",
      recipeId: "rec-a",
      objectKey: "u-member/rec-a/cover.webp",
      imageType: "cover",
      altText: "Cover photo",
      mimeType: "image/webp",
      sizeBytes: 150000,
      width: 1200,
      height: 900,
    });

    await expect(
      db.insert(schema.recipeImages).values({
        id: "img-a-cover-2",
        recipeId: "rec-a",
        objectKey: "u-member/rec-a/cover-2.webp",
        imageType: "cover",
        altText: "Second cover",
        mimeType: "image/webp",
        sizeBytes: 120000,
        width: 1200,
        height: 900,
      }),
    ).rejects.toThrow();

    // Same-recipe step FK: step image referencing a step from ANOTHER recipe must be rejected (DB-02)
    await expect(
      db.insert(schema.recipeImages).values({
        id: "img-cross-recipe-step",
        recipeId: "rec-a",
        stepId: "step-b-1",
        objectKey: "u-member/rec-a/cross.webp",
        imageType: "step",
        altText: "Cross recipe step",
        mimeType: "image/webp",
        sizeBytes: 100000,
        width: 800,
        height: 600,
      }),
    ).rejects.toThrow();

    // Valid same-recipe step image succeeds
    await db.insert(schema.recipeImages).values({
      id: "img-valid-step",
      recipeId: "rec-a",
      stepId: "step-a-1",
      objectKey: "u-member/rec-a/step1.webp",
      imageType: "step",
      altText: "Step 1",
      mimeType: "image/webp",
      sizeBytes: 100000,
      width: 800,
      height: 600,
    });

    // Moderation log single-target CHECK constraint
    await expect(
      d1
        .prepare(
          "INSERT INTO moderation_logs (id, admin_id, recipe_id, target_user_id, action, reason) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind("log-bad", "u-admin", "rec-a", "u-member", "hide", "Both targets set")
        .run(),
    ).rejects.toThrow();

    await db.insert(schema.moderationLogs).values({
      id: "log-valid",
      adminId: "u-admin",
      recipeId: "rec-a",
      action: "review_ok",
      reason: "Verified valid target constraint",
    });

    // Duplicate bookmark rejected by composite PK
    await db.insert(schema.savedRecipes).values({ userId: "u-member", recipeId: "rec-a" });
    await expect(
      db.insert(schema.savedRecipes).values({ userId: "u-member", recipeId: "rec-a" }),
    ).rejects.toThrow();
  });

  it("rolls back an entire atomic D1 batch when a later statement fails (DB-04)", async () => {
    const d1 = proxy.env.DB;
    const db = createDb(d1);

    await expect(
      d1.batch([
        d1
          .prepare("INSERT INTO recipes (id, author_id, title, slug) VALUES (?, ?, ?, ?)")
          .bind("rec-batch-rollback", "u-member", "Should Rollback", "should-rollback"),
        // Invalid FK forces batch rollback
        d1
          .prepare("INSERT INTO recipe_categories (recipe_id, category_id) VALUES (?, ?)")
          .bind("rec-batch-rollback", "non-existent-category"),
      ]),
    ).rejects.toThrow();

    const rows = await db
      .select()
      .from(schema.recipes)
      .where(eq(schema.recipes.id, "rec-batch-rollback"));
    expect(rows).toHaveLength(0);
  });

  it("synchronizes FTS5 atomically and never leaks hidden recipes even if FTS is stale (DB-05)", async () => {
    const d1 = proxy.env.DB;

    // Sync rec-a into FTS5
    await d1.batch(
      buildFtsUpsertStatements(d1, {
        recipeId: "rec-a",
        title: "Ayam Masak Kicap",
        description: "Sweet soy braised chicken",
        ingredientNames: ["Chicken", "Sweet Soy Sauce"],
      }),
    );

    const hits = await searchPublishedRecipesFts(d1, "sweet soy");
    expect(hits.map((h) => h.id)).toContain("rec-a");

    // Malformed search expression must not throw
    const safeHits = await searchPublishedRecipesFts(d1, 'chicken "unclosed * (OR)');
    expect(Array.isArray(safeHits)).toBe(true);

    // Simulate stale FTS5 index: hide recipe WITHOUT deleting FTS row
    await d1.prepare("UPDATE recipes SET status = 'hidden' WHERE id = ?").bind("rec-a").run();
    const afterHide = await searchPublishedRecipesFts(d1, "sweet soy");
    expect(afterHide.map((h) => h.id)).not.toContain("rec-a");

    // Clean up FTS row and restore published state
    await d1.batch([
      buildFtsDeleteStatement(d1, "rec-a"),
      d1.prepare("UPDATE recipes SET status = 'published' WHERE id = ?").bind("rec-a"),
    ]);
  });

  it("reads, writes, deletes private R2 objects and enqueues durable cleanup retries", async () => {
    const key = "u-member/rec-a/smoke-test.webp";
    const payload = new TextEncoder().encode("synthetic-webp-bytes");

    await putR2Object(proxy.env.RECIPE_IMAGES, key, payload, {
      contentType: "image/webp",
      customMetadata: { recipeId: "rec-a" },
    });

    const fetched = await getR2Object(proxy.env.RECIPE_IMAGES, key);
    expect(fetched).not.toBeNull();
    expect(fetched?.httpMetadata?.contentType).toBe("image/webp");
    expect(await fetched?.text()).toBe("synthetic-webp-bytes");

    await deleteR2Object(proxy.env.RECIPE_IMAGES, key);
    const afterDelete = await getR2Object(proxy.env.RECIPE_IMAGES, key);
    expect(afterDelete).toBeNull();

    // Also verify AVATARS bucket is independently bound
    const avatarKey = "u-member/avatar.webp";
    await putR2Object(proxy.env.AVATARS, avatarKey, payload, { contentType: "image/webp" });
    expect(await getR2Object(proxy.env.AVATARS, avatarKey)).not.toBeNull();
    await deleteR2Object(proxy.env.AVATARS, avatarKey);

    // Durable cleanup queue
    await enqueueStorageCleanup(proxy.env.DB, {
      bucket: "recipe_images",
      objectKey: key,
      reason: "d1_insert_failed",
      lastError: "Simulated D1 failure",
    });

    const queued = await createDb(proxy.env.DB)
      .select()
      .from(schema.storageCleanupQueue)
      .where(eq(schema.storageCleanupQueue.objectKey, key));
    expect(queued).toHaveLength(1);
    expect(queued[0]?.reason).toBe("d1_insert_failed");
  });
});
