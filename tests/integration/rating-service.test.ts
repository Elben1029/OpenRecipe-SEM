import { existsSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitRatingAction } from "@/features/ratings/actions";
import { getMemberRating, getRatingSummary } from "@/features/ratings/service";
import { getD1Database } from "@/lib/cloudflare";
import { AuthError } from "@/lib/permissions";

const { requireActiveMember, revalidatePath } = vi.hoisted(() => ({
  requireActiveMember: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/permissions", () => ({
  requireActiveMember,
  AuthError: class extends Error {
    constructor(_code: string, message: string) {
      super(message);
    }
  },
}));

// Run the service's SQL against SQLite, adapting only the D1 methods it uses.
let db: DatabaseSync;
vi.mock("@/lib/cloudflare", () => ({
  getD1Database: () => ({
    prepare(sql: string) {
      const statement = db.prepare(sql);
      return {
        bind(...values: (string | number)[]) {
          return {
            first: async () => statement.get(...values) ?? null,
            run: async () => statement.run(...values),
          };
        },
      };
    },
  }),
}));

const migration = new URL("../../drizzle/migrations/0002_recipe_ratings.sql", import.meta.url);
// PR #3 can run independently until the storage migration from PR #2 lands.
const ratingsSql = existsSync(migration)
  ? readFileSync(migration, "utf8")
  : `CREATE TABLE recipe_ratings (
       user_id TEXT, recipe_id TEXT, score INTEGER,
       created_at INTEGER DEFAULT (unixepoch()), updated_at INTEGER DEFAULT (unixepoch()),
       PRIMARY KEY (user_id, recipe_id)
     )`;

beforeEach(() => {
  vi.clearAllMocks();
  requireActiveMember.mockResolvedValue({ userId: "alice" });
  db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE profiles (user_id TEXT PRIMARY KEY, status TEXT);
    CREATE TABLE recipes (
      id TEXT PRIMARY KEY, author_id TEXT, slug TEXT, status TEXT, deleted_at INTEGER
    );
    INSERT INTO profiles VALUES ('author', 'active'), ('alice', 'active'), ('bob', 'active');
    INSERT INTO recipes VALUES ('r1', 'author', 'soup', 'published', NULL),
                               ('r2', 'author', 'rice', 'published', NULL);
  `);
  db.exec(ratingsSql);
});

afterEach(() => db.close());

async function expectRejected(recipeId: string, slug: string, message: string) {
  expect(await submitRatingAction(recipeId, 4, slug)).toEqual({ ok: false, message });
  expect(db.prepare("SELECT * FROM recipe_ratings").all()).toHaveLength(0);
  expect(revalidatePath).not.toHaveBeenCalled();
}

describe("Recipe rating service and server action (CR-OR-001)", () => {
  it("returns an empty summary and no personal score for an unrated recipe", async () => {
    const d1 = getD1Database();
    expect(await getRatingSummary(d1, "r1")).toEqual({ average: null, count: 0 });
    expect(await getMemberRating(d1, "alice", "r1")).toBeNull();
  });

  it("saves a first rating for the signed-in member and refreshes the recipe", async () => {
    expect(await submitRatingAction(" r1 ", 5, "soup")).toEqual({
      ok: true,
      score: 5,
      summary: { average: 5, count: 1 },
    });
    expect(await getMemberRating(getD1Database(), "alice", "r1")).toBe(5);
    expect(revalidatePath).toHaveBeenCalledWith("/recipes/soup");
  });

  it("updates a vote without replacing its original creation time", async () => {
    await submitRatingAction("r1", 5, "soup");
    db.exec("UPDATE recipe_ratings SET created_at = 100, updated_at = 100");
    expect(await submitRatingAction("r1", 1, "soup")).toMatchObject({
      ok: true,
      summary: { average: 1, count: 1 },
    });
    const row = db.prepare("SELECT * FROM recipe_ratings").get();
    expect(row).toMatchObject({ score: 1, created_at: 100 });
    expect(row?.updated_at).toBeGreaterThan(100);
  });

  it("recalculates the average without increasing the count on a repeat vote", async () => {
    const d1 = getD1Database();
    await submitRatingAction("r1", 5, "soup");
    requireActiveMember.mockResolvedValueOnce({ userId: "bob" });
    await submitRatingAction("r1", 3, "soup");
    expect(await getRatingSummary(d1, "r1")).toEqual({ average: 4, count: 2 });
    await submitRatingAction("r1", 1, "soup");
    expect(await getRatingSummary(d1, "r1")).toEqual({ average: 2, count: 2 });
    expect(await getMemberRating(d1, "alice", "r1")).toBe(1);
    expect(await getMemberRating(d1, "bob", "r1")).toBe(3);
  });

  it("keeps the same member's ratings separate across recipes", async () => {
    await submitRatingAction("r1", 4, "soup");
    await submitRatingAction("r2", 2, "rice");
    const d1 = getD1Database();
    expect(await getRatingSummary(d1, "r1")).toEqual({ average: 4, count: 1 });
    expect(await getRatingSummary(d1, "r2")).toEqual({ average: 2, count: 1 });
  });

  it.each(["UNAUTHENTICATED", "SUSPENDED"] as const)("rejects a %s viewer", async (code) => {
    requireActiveMember.mockRejectedValueOnce(new AuthError(code, "Access denied"));
    await expectRejected("r1", "soup", "Access denied");
  });

  it.each([
    ["draft", "UPDATE recipes SET status = 'draft'"],
    ["hidden", "UPDATE recipes SET status = 'hidden'"],
    ["deleted", "UPDATE recipes SET deleted_at = 100"],
    ["inactive author", "UPDATE profiles SET status = 'suspended' WHERE user_id = 'author'"],
  ])("checks recipe visibility at submission time (%s)", async (_reason, sql) => {
    db.exec(sql);
    await expectRejected("r1", "soup", "Recipe unavailable. Refresh the page.");
  });

  it("rejects a slug belonging to a different recipe", async () => {
    await expectRejected("r1", "rice", "Recipe unavailable. Refresh the page.");
  });
});
