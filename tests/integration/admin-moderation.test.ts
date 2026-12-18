import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import { buildFtsUpsertStatements, searchPublishedRecipesFts } from "@/db/fts";
import { ensureProfileForUser, type ViewerProfile } from "@/features/profiles/service";
import {
  createAdminCategory,
  listModerationLogs,
  moderateRecipeVisibility,
  moderateUserAccount,
  submitRecipeReport,
  toggleCategoryActive,
} from "@/features/admin/service";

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

describe("Administration & Moderation D1 Integration (D09)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;
  let admin: ViewerProfile;
  let member: ViewerProfile;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d9-test-"));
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
      { id: "u-admin", name: "Mod Admin", email: "admin@test.local", emailVerified: true },
      { id: "u-member", name: "Regular Member", email: "member@test.local", emailVerified: true },
    ]);
    admin = await ensureProfileForUser(
      db,
      { id: "u-admin", name: "Mod Admin", email: "admin@test.local" },
      "admin@test.local",
    );
    member = await ensureProfileForUser(db, {
      id: "u-member",
      name: "Regular Member",
      email: "member@test.local",
    });

    // Active Better Auth session for member to test session revocation on suspend
    await db.insert(schema.session).values({
      id: "sess-member-1",
      userId: "u-member",
      token: "tok-member-1",
      expiresAt: new Date(Date.now() + 86400_000),
      updatedAt: new Date(),
    });

    await db.insert(schema.recipes).values({
      id: "r-mod-1",
      authorId: "u-member",
      title: "Suspicious Spam Dish",
      slug: "suspicious-spam-dish",
      description: "Spam links.",
      status: "published",
      publishedAt: 1765324800,
    });
    await d1.batch(
      buildFtsUpsertStatements(d1, {
        recipeId: "r-mod-1",
        title: "Suspicious Spam Dish",
        description: "Spam links.",
        ingredientNames: [],
      }),
    );
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("enforces role checks, reporting, atomic hide/restore with audit logs, user suspension, and category management (MOD-01..06)", async () => {
    const d1 = proxy.env.DB;
    const db = createDb(d1);

    // MOD-03: Ordinary member denied admin actions
    const memberHideAttempt = await moderateRecipeVisibility(d1, member, {
      recipeId: "r-mod-1",
      targetStatus: "hidden",
      reason: "Unauthorized attempt",
    });
    expect(memberHideAttempt.ok).toBe(false);
    if (!memberHideAttempt.ok) expect(memberHideAttempt.code).toBe("FORBIDDEN");

    const memberCatAttempt = await createAdminCategory(d1, member, {
      name: "Hacked Category",
      type: "tag",
    });
    expect(memberCatAttempt.ok).toBe(false);

    // MOD-01: Member submits report; duplicate pending report blocked
    const rep = await submitRecipeReport(d1, member, {
      recipeId: "r-mod-1",
      reason: "spam",
      description: "Contains promotional spam.",
    });
    expect(rep.ok).toBe(true);
    if (!rep.ok) return;

    const dupRep = await submitRecipeReport(d1, member, {
      recipeId: "r-mod-1",
      reason: "spam",
    });
    expect(dupRep.ok).toBe(false);

    // MOD-02: Admin hides recipe & resolves report atomically -> removed from FTS5 & audit logged
    const hideRes = await moderateRecipeVisibility(d1, admin, {
      recipeId: "r-mod-1",
      targetStatus: "hidden",
      reason: "Confirmed promotional spam",
      reportId: rep.data.reportId,
    });
    expect(hideRes.ok).toBe(true);
    expect(await searchPublishedRecipesFts(d1, "suspicious")).toHaveLength(0);

    // Restore recipe -> back in FTS5 & audit logged
    const restoreRes = await moderateRecipeVisibility(d1, admin, {
      recipeId: "r-mod-1",
      targetStatus: "published",
      reason: "Author resolved the issue after review",
    });
    expect(restoreRes.ok).toBe(true);
    expect((await searchPublishedRecipesFts(d1, "suspicious")).map((h) => h.id)).toContain(
      "r-mod-1",
    );

    // MOD-04: Admin suspends member -> status suspended + Better Auth sessions revoked atomically
    const suspRes = await moderateUserAccount(d1, admin, {
      targetUserId: member.userId,
      targetStatus: "suspended",
      reason: "Repeated policy violations",
    });
    expect(suspRes.ok).toBe(true);

    const remainingSessions = await db
      .select()
      .from(schema.session)
      .where(eq(schema.session.userId, member.userId));
    expect(remainingSessions).toHaveLength(0);

    // Audit log recorded all 3 moderation actions
    const logs = await listModerationLogs(d1, 10);
    expect(logs).toHaveLength(3);
    expect(new Set(logs.map((l) => l.action))).toEqual(
      new Set(["hide_recipe", "restore_recipe", "suspend_user"]),
    );

    // MOD-06: Admin creates & archives category
    const cat = await createAdminCategory(d1, admin, {
      name: "Sarawak Heritage",
      type: "cuisine",
      description: "Traditional Sarawak dishes.",
    });
    expect(cat.ok).toBe(true);
    if (!cat.ok) return;

    const archiveRes = await toggleCategoryActive(d1, admin, cat.data.id, false);
    expect(archiveRes.ok).toBe(true);
  });
});
