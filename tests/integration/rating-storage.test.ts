import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { createDb, schema } from "@/db/client";

const migrationsDir = path.resolve(import.meta.dirname, "../../drizzle/migrations");
const baselineMigrations = ["0000_initial_schema.sql", "0001_add_recipes_fts5.sql"];
const ratingMigration = "0002_recipe_ratings.sql";

async function openLocalDatabase() {
  const persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-rating-storage-"));
  const previousConfigHome = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = path.join(persistDir, "xdg");
  try {
    const proxy = await getPlatformProxy<Env>({
      configPath: path.resolve(import.meta.dirname, "../../wrangler.jsonc"),
      persist: { path: persistDir },
    });
    return {
      d1: proxy.env.DB,
      async close() {
        await proxy.dispose();
        fs.rmSync(persistDir, { recursive: true, force: true });
      },
    };
  } finally {
    if (previousConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previousConfigHome;
  }
}

async function applyMigrations(d1: D1Database, filenames: string[]) {
  for (const filename of filenames) {
    const contents = fs.readFileSync(path.join(migrationsDir, filename), "utf8");
    const statements = contents
      .split("--> statement-breakpoint")
      .map((chunk) =>
        chunk
          .split("\n")
          .filter((line) => !line.trim().startsWith("--"))
          .join("\n")
          .trim(),
      )
      .filter(Boolean);
    for (const statement of statements) await d1.prepare(statement).run();
  }
}

async function seedFixtures(d1: D1Database) {
  const db = createDb(d1);
  await db.insert(schema.user).values([
    { id: "owner", name: "Owner", email: "owner@test.local" },
    { id: "member-a", name: "Member A", email: "a@test.local" },
    { id: "member-b", name: "Member B", email: "b@test.local" },
  ]);
  await db.insert(schema.profiles).values([
    { userId: "owner", username: "owner", displayName: "Owner" },
    { userId: "member-a", username: "member_a", displayName: "Member A" },
    { userId: "member-b", username: "member_b", displayName: "Member B" },
  ]);
  await db.insert(schema.recipes).values([
    { id: "recipe-a", authorId: "owner", title: "Recipe A", slug: "recipe-a", status: "published" },
    { id: "recipe-b", authorId: "owner", title: "Recipe B", slug: "recipe-b", status: "published" },
  ]);
  await db.insert(schema.savedRecipes).values([
    { userId: "member-a", recipeId: "recipe-a" },
    { userId: "member-b", recipeId: "recipe-b" },
  ]);
  await d1
    .prepare(
      "INSERT INTO recipes_fts (recipe_id, title, description, ingredient_names) VALUES (?, ?, ?, ?)",
    )
    .bind("recipe-a", "Recipe A", "Synthetic fixture", "rice")
    .run();
}

function insertRating(d1: D1Database, userId: string, recipeId: string, score: number | null) {
  return d1
    .prepare("INSERT INTO recipe_ratings (user_id, recipe_id, score) VALUES (?, ?, ?)")
    .bind(userId, recipeId, score)
    .run();
}

async function snapshot(d1: D1Database) {
  const [users, profiles, recipes, bookmarks, search] = await Promise.all([
    d1.prepare('SELECT * FROM "user" ORDER BY id').all(),
    d1.prepare("SELECT * FROM profiles ORDER BY user_id").all(),
    d1.prepare("SELECT * FROM recipes ORDER BY id").all(),
    d1.prepare("SELECT * FROM saved_recipes ORDER BY user_id, recipe_id").all(),
    d1.prepare("SELECT * FROM recipes_fts ORDER BY recipe_id").all(),
  ]);
  return {
    users: users.results,
    profiles: profiles.results,
    recipes: recipes.results,
    bookmarks: bookmarks.results,
    search: search.results,
  };
}

describe("Recipe ratings storage (CR-OR-001)", () => {
  describe("fresh D1 database", () => {
    let local: Awaited<ReturnType<typeof openLocalDatabase>>;
    let d1: D1Database;

    beforeAll(async () => {
      local = await openLocalDatabase();
      d1 = local.d1;
      await applyMigrations(d1, [...baselineMigrations, ratingMigration]);
      await seedFixtures(d1);
    });

    afterAll(async () => {
      await local?.close();
    });

    beforeEach(async () => {
      await d1.prepare("DELETE FROM recipe_ratings").run();
    });

    it("creates all baseline tables and the empty rating table with its lookup index", async () => {
      const { results } = await d1
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all<{ name: string }>();
      expect(results.map((row) => row.name)).toEqual(
        expect.arrayContaining([
          "account",
          "session",
          "user",
          "verification",
          "profiles",
          "categories",
          "ingredients",
          "recipe_categories",
          "recipe_images",
          "recipe_ingredients",
          "recipe_steps",
          "recipes",
          "saved_recipes",
          "moderation_logs",
          "reports",
          "storage_cleanup_queue",
          "recipes_fts",
          "recipe_ratings",
        ]),
      );
      expect(await d1.prepare("SELECT COUNT(*) AS count FROM recipe_ratings").first()).toEqual({
        count: 0,
      });
      expect(
        await d1
          .prepare(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'recipe_ratings_recipe_idx'",
          )
          .first(),
      ).toEqual({ name: "recipe_ratings_recipe_idx" });
    });

    it.each([1, 2, 3, 4, 5])("accepts integer score %i", async (score) => {
      await insertRating(d1, "member-a", "recipe-a", score);
      expect(
        await d1.prepare("SELECT score, typeof(score) AS storage_type FROM recipe_ratings").first(),
      ).toEqual({ score, storage_type: "integer" });
    });

    it.each([0, 6, 2.5])("rejects out-of-range or fractional score %s", async (score) => {
      await expect(insertRating(d1, "member-a", "recipe-a", score)).rejects.toThrow(
        /CHECK constraint failed/i,
      );
    });

    it("rejects NULL scores", async () => {
      await expect(insertRating(d1, "member-a", "recipe-a", null)).rejects.toThrow(
        /NOT NULL constraint failed/i,
      );
    });

    it("rejects nonexistent profile and recipe references", async () => {
      await expect(insertRating(d1, "missing", "recipe-a", 3)).rejects.toThrow(
        /FOREIGN KEY constraint failed/i,
      );
      await expect(insertRating(d1, "member-a", "missing", 3)).rejects.toThrow(
        /FOREIGN KEY constraint failed/i,
      );
    });

    it("rejects duplicate votes but permits multiple members and multiple recipes", async () => {
      await insertRating(d1, "member-a", "recipe-a", 5);
      await expect(insertRating(d1, "member-a", "recipe-a", 1)).rejects.toThrow(
        /UNIQUE constraint failed/i,
      );
      await insertRating(d1, "member-b", "recipe-a", 3);
      await insertRating(d1, "member-a", "recipe-b", 4);
      expect(await d1.prepare("SELECT COUNT(*) AS count FROM recipe_ratings").first()).toEqual({
        count: 3,
      });
    });

    it("supports aggregate reads and idempotent upserts with explicit modification timestamps", async () => {
      const db = createDb(d1);
      const summary = () =>
        d1
          .prepare(
            "SELECT AVG(score) AS average, COUNT(*) AS count FROM recipe_ratings WHERE recipe_id = ?",
          )
          .bind("recipe-a")
          .first();
      expect(await summary()).toEqual({ average: null, count: 0 });
      await insertRating(d1, "member-a", "recipe-a", 5);
      await insertRating(d1, "member-b", "recipe-a", 3);
      expect(await summary()).toEqual({ average: 4, count: 2 });
      const original = await db.query.recipeRatings.findFirst({
        where: (rating, { and, eq }) =>
          and(eq(rating.userId, "member-a"), eq(rating.recipeId, "recipe-a")),
      });
      expect(original?.createdAt).toBeGreaterThan(0);
      expect(original?.updatedAt).toBe(original?.createdAt);
      const updatedAt = original!.createdAt + 60;
      for (let attempt = 0; attempt < 2; attempt++) {
        await db
          .insert(schema.recipeRatings)
          .values({ userId: "member-a", recipeId: "recipe-a", score: 1, updatedAt })
          .onConflictDoUpdate({
            target: [schema.recipeRatings.userId, schema.recipeRatings.recipeId],
            set: { score: 1, updatedAt },
          });
        expect(await summary()).toEqual({ average: 2, count: 2 });
      }
      expect(
        await d1
          .prepare(
            "SELECT score, created_at, updated_at FROM recipe_ratings WHERE user_id = ? AND recipe_id = ?",
          )
          .bind("member-a", "recipe-a")
          .first(),
      ).toEqual({ score: 1, created_at: original!.createdAt, updated_at: updatedAt });
    });

    it("cascades hard deletions of the referenced profile and recipe", async () => {
      await d1
        .prepare(
          "INSERT INTO user (id, name, email) VALUES ('temporary', 'Temporary', 'temporary@test.local')",
        )
        .run();
      await d1
        .prepare(
          "INSERT INTO profiles (user_id, username, display_name) VALUES ('temporary', 'temporary', 'Temporary')",
        )
        .run();
      await d1
        .prepare(
          "INSERT INTO recipes (id, author_id, title, slug) VALUES ('temporary-recipe', 'owner', 'Temporary recipe', 'temporary-recipe')",
        )
        .run();
      await insertRating(d1, "temporary", "recipe-a", 5);
      await insertRating(d1, "member-a", "temporary-recipe", 4);
      await insertRating(d1, "member-b", "recipe-a", 3);
      await d1.prepare("DELETE FROM profiles WHERE user_id = 'temporary'").run();
      await d1.prepare("DELETE FROM recipes WHERE id = 'temporary-recipe'").run();
      const { results } = await d1
        .prepare("SELECT user_id, recipe_id, score FROM recipe_ratings")
        .all();
      expect(results).toEqual([{ user_id: "member-b", recipe_id: "recipe-a", score: 3 }]);
    });
  });

  it("upgrades a populated v1.0.0 database without reseeding or changing existing records", async () => {
    const local = await openLocalDatabase();
    try {
      const { d1 } = local;
      await applyMigrations(d1, baselineMigrations);
      await seedFixtures(d1);
      const before = await snapshot(d1);
      expect(before.profiles).toHaveLength(3);
      expect(before.recipes).toHaveLength(2);
      expect(before.bookmarks).toHaveLength(2);
      expect(before.search).toHaveLength(1);
      expect(
        await d1.prepare("SELECT name FROM sqlite_master WHERE name = 'recipe_ratings'").first(),
      ).toBeNull();

      await applyMigrations(d1, [ratingMigration]);

      const after = await snapshot(d1);
      expect(after).toEqual(before);
      expect(await d1.prepare("SELECT COUNT(*) AS count FROM recipe_ratings").first()).toEqual({
        count: 0,
      });
      const integrity = await d1.prepare("PRAGMA foreign_key_check").all();
      expect(integrity.results).toEqual([]);
      console.info(
        "v1.0.0 upgrade preserved:",
        JSON.stringify({
          profiles: after.profiles.map((row) => row.user_id),
          recipes: after.recipes.map((row) => row.id),
          bookmarks: after.bookmarks.map((row) => [row.user_id, row.recipe_id]),
          users: after.users.length,
          searchRows: after.search.length,
          ratings: 0,
          foreignKeyViolations: integrity.results.length,
        }),
      );
    } finally {
      await local.close();
    }
  });
});
