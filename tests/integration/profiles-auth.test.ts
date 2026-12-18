import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import {
  ensureProfileForUser,
  getPublicContributorProfile,
  updateMemberProfile,
} from "@/features/profiles/service";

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

describe("Profiles & Authentication D1 Integration (D04)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d4-test-"));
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
      { id: "u-sarah-1", name: "Sarah Lim", email: "sarah1@test.local", emailVerified: true },
      { id: "u-sarah-2", name: "Sarah Lim", email: "sarah2@test.local", emailVerified: true },
      { id: "u-admin-1", name: "Site Owner", email: "owner@openrecipe.local", emailVerified: true },
      {
        id: "u-suspended",
        name: "Suspended User",
        email: "suspended@test.local",
        emailVerified: true,
      },
    ]);
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("provisions profiles idempotently, resolves username collisions, and bootstraps admin safely (AUTH-01, AUTH-02)", async () => {
    const db = createDb(proxy.env.DB);

    const first = await ensureProfileForUser(db, {
      id: "u-sarah-1",
      name: "Sarah Lim",
      email: "sarah1@test.local",
    });
    const repeat = await ensureProfileForUser(db, {
      id: "u-sarah-1",
      name: "Sarah Lim",
      email: "sarah1@test.local",
    });

    expect(first.username).toBe("sarah_lim");
    expect(first.role).toBe("member");
    expect(repeat.username).toBe(first.username);

    // Second user with same display name resolves collision automatically
    const second = await ensureProfileForUser(db, {
      id: "u-sarah-2",
      name: "Sarah Lim",
      email: "sarah2@test.local",
    });
    expect(second.username).toBe("sarah_lim_2");
    expect(second.role).toBe("member");

    // Admin bootstrap email receives admin role strictly on server
    const admin = await ensureProfileForUser(
      db,
      { id: "u-admin-1", name: "Site Owner", email: "owner@openrecipe.local" },
      "owner@openrecipe.local",
    );
    expect(admin.role).toBe("admin");
  });

  it("validates profile updates, rejects duplicate usernames, and blocks suspended accounts (PRO-01, SEC-04)", async () => {
    const db = createDb(proxy.env.DB);
    const sarah = await ensureProfileForUser(db, {
      id: "u-sarah-1",
      name: "Sarah Lim",
      email: "sarah1@test.local",
    });

    // Valid update
    const okResult = await updateMemberProfile(db, sarah, {
      displayName: "Sarah's Kitchen",
      username: "sarahskitchen",
      bio: "Sharing Sabah and Malaysian family recipes.",
    });
    expect(okResult.ok).toBe(true);
    if (okResult.ok) {
      expect(okResult.profile.username).toBe("sarahskitchen");
      expect(okResult.profile.bio).toBe("Sharing Sabah and Malaysian family recipes.");
    }

    // Duplicate username rejected
    const sarah2 = await ensureProfileForUser(db, {
      id: "u-sarah-2",
      name: "Sarah Lim",
      email: "sarah2@test.local",
    });
    const dupResult = await updateMemberProfile(db, sarah2, {
      displayName: "Sarah Two",
      username: "sarahskitchen",
      bio: "",
    });
    expect(dupResult.ok).toBe(false);
    if (!dupResult.ok) {
      expect(dupResult.fieldErrors?.username).toMatch(/already taken/i);
    }

    // Suspended account blocked from updating profile (SEC-04)
    const suspended = await ensureProfileForUser(db, {
      id: "u-suspended",
      name: "Suspended User",
      email: "suspended@test.local",
    });
    await db
      .update(schema.profiles)
      .set({ status: "suspended" })
      .where(eq(schema.profiles.userId, "u-suspended"));

    const suspendedResult = await updateMemberProfile(
      db,
      { ...suspended, status: "suspended" },
      { displayName: "Should Fail", username: "should_fail", bio: "" },
    );
    expect(suspendedResult.ok).toBe(false);
  });

  it("exposes only published recipes and never leaks private email on public profiles (FR-02)", async () => {
    const db = createDb(proxy.env.DB);

    await db.insert(schema.recipes).values([
      {
        id: "rec-pub-1",
        authorId: "u-sarah-1",
        title: "Published Curry",
        slug: "published-curry",
        status: "published",
        publishedAt: 1765324800,
      },
      {
        id: "rec-draft-1",
        authorId: "u-sarah-1",
        title: "Private Draft",
        slug: "private-draft",
        status: "draft",
      },
      {
        id: "rec-hidden-1",
        authorId: "u-sarah-1",
        title: "Moderated Hidden",
        slug: "moderated-hidden",
        status: "hidden",
      },
    ]);

    const pub = await getPublicContributorProfile(db, "sarahskitchen");
    expect(pub).not.toBeNull();
    expect(pub?.publishedRecipes.map((r) => r.slug)).toEqual(["published-curry"]);
    // Ensure private email is not present on the returned object
    expect("email" in (pub as unknown as Record<string, unknown>)).toBe(false);

    // Suspended profile is not publicly visible
    const suspendedPub = await getPublicContributorProfile(db, "suspended_user");
    expect(suspendedPub).toBeNull();
  });
});
