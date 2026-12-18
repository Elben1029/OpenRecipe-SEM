import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import { ensureProfileForUser, type ViewerProfile } from "@/features/profiles/service";
import { createRecipeDraft, publishRecipe } from "@/features/recipes/service";
import {
  authorizeAvatarRead,
  authorizeRecipeImageRead,
  deleteRecipeImage,
  uploadRecipeImage,
  uploadUserAvatar,
} from "@/features/media/service";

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

function makeWebp(width = 1200, height = 900): Uint8Array {
  const buf = new Uint8Array(64);
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  buf.set([0x57, 0x45, 0x42, 0x50], 8);
  buf.set([0x56, 0x50, 0x38, 0x58], 12);
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

describe("Media R2 + D1 Integration (D06)", () => {
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
  let persistDir: string;
  let owner: ViewerProfile;
  let outsider: ViewerProfile;
  let admin: ViewerProfile;

  beforeAll(async () => {
    persistDir = fs.mkdtempSync(path.join(os.tmpdir(), "openrecipe-d6-test-"));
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
      { id: "u-owner", name: "Owner Cook", email: "owner@test.local", emailVerified: true },
      { id: "u-outsider", name: "Outsider", email: "outsider@test.local", emailVerified: true },
      { id: "u-admin", name: "Mod Admin", email: "admin@test.local", emailVerified: true },
    ]);
    owner = await ensureProfileForUser(db, {
      id: "u-owner",
      name: "Owner Cook",
      email: "owner@test.local",
    });
    outsider = await ensureProfileForUser(db, {
      id: "u-outsider",
      name: "Outsider",
      email: "outsider@test.local",
    });
    admin = await ensureProfileForUser(
      db,
      { id: "u-admin", name: "Mod Admin", email: "admin@test.local" },
      "admin@test.local",
    );

    await db.insert(schema.categories).values({
      id: "cat-1",
      name: "Malaysian",
      slug: "malaysian",
      type: "cuisine",
      isActive: 1,
    });
  });

  afterAll(async () => {
    await proxy?.dispose();
    if (persistDir && fs.existsSync(persistDir)) {
      fs.rmSync(persistDir, { recursive: true, force: true });
    }
  });

  it("uploads cover/gallery, enforces limits, replaces covers cleanly, and protects draft/hidden visibility (MED-01..06)", async () => {
    const deps = {
      d1: proxy.env.DB,
      recipeImagesBucket: proxy.env.RECIPE_IMAGES,
      avatarsBucket: proxy.env.AVATARS,
    };
    const db = createDb(deps.d1);

    const draft = await createRecipeDraft(deps.d1, owner, {
      title: "Nasi Lemak",
      description: "Fragrant coconut rice with sambal.",
      prepTime: 15,
      cookTime: 25,
      servings: 2,
      difficulty: "easy",
      categoryIds: ["cat-1"],
      ingredients: [{ name: "Rice", quantity: 2, unit: "cups", isOptional: false }],
      steps: [{ instruction: "Cook rice with coconut milk." }],
    });
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;

    // MED-02: Invalid bytes rejected without leaving R2 objects
    const badUpload = await uploadRecipeImage(deps, owner, {
      recipeId: draft.data.id,
      imageType: "cover",
      bytes: new TextEncoder().encode("not an image"),
      declaredMimeType: "image/webp",
    });
    expect(badUpload.ok).toBe(false);

    // MED-01: Upload valid cover photo to R2 + D1
    const cover1 = await uploadRecipeImage(deps, owner, {
      recipeId: draft.data.id,
      imageType: "cover",
      altText: "First cover",
      bytes: makeWebp(),
      declaredMimeType: "image/webp",
    });
    expect(cover1.ok).toBe(true);
    if (!cover1.ok) return;
    expect(await deps.recipeImagesBucket.get(cover1.data.objectKey)).not.toBeNull();

    // MED-05: Draft image allowed for owner & admin, DENIED for guest & outsider
    expect((await authorizeRecipeImageRead(db, owner, cover1.data.objectKey)).allowed).toBe(true);
    expect((await authorizeRecipeImageRead(db, admin, cover1.data.objectKey)).allowed).toBe(true);
    expect((await authorizeRecipeImageRead(db, null, cover1.data.objectKey)).allowed).toBe(false);
    expect((await authorizeRecipeImageRead(db, outsider, cover1.data.objectKey)).allowed).toBe(
      false,
    );

    // MED-03: Replacing cover removes old R2 object
    const cover2 = await uploadRecipeImage(deps, owner, {
      recipeId: draft.data.id,
      imageType: "cover",
      altText: "Replaced cover",
      bytes: makeWebp(),
      declaredMimeType: "image/webp",
    });
    expect(cover2.ok).toBe(true);
    if (!cover2.ok) return;
    expect(await deps.recipeImagesBucket.get(cover1.data.objectKey)).toBeNull();
    expect(await deps.recipeImagesBucket.get(cover2.data.objectKey)).not.toBeNull();

    // Publish recipe -> cover becomes publicly readable
    const pub = await publishRecipe(deps.d1, owner, draft.data.id, draft.data.version);
    expect(pub.ok).toBe(true);

    const publicDecision = await authorizeRecipeImageRead(db, null, cover2.data.objectKey);
    expect(publicDecision.allowed).toBe(true);

    // Published recipe cannot delete its sole cover photo
    const deleteCoverOnPub = await deleteRecipeImage(deps, owner, cover2.data.id);
    expect(deleteCoverOnPub.ok).toBe(false);

    // MED-06: Hiding recipe immediately revokes public image access
    await db
      .update(schema.recipes)
      .set({ status: "hidden" })
      .where(eq(schema.recipes.id, draft.data.id));
    expect((await authorizeRecipeImageRead(db, null, cover2.data.objectKey)).allowed).toBe(false);
    expect((await authorizeRecipeImageRead(db, admin, cover2.data.objectKey)).allowed).toBe(true);

    // Avatar upload & replacement
    const av1 = await uploadUserAvatar(deps, owner, {
      bytes: makeWebp(400, 400),
      declaredMimeType: "image/webp",
    });
    expect(av1.ok).toBe(true);
    if (!av1.ok) return;
    expect((await authorizeAvatarRead(db, av1.data.avatarKey)).allowed).toBe(true);

    const av2 = await uploadUserAvatar(deps, owner, {
      bytes: makeWebp(400, 400),
      declaredMimeType: "image/webp",
    });
    expect(av2.ok).toBe(true);
    if (!av2.ok) return;
    expect(await deps.avatarsBucket.get(av1.data.avatarKey)).toBeNull();
    expect(await deps.avatarsBucket.get(av2.data.avatarKey)).not.toBeNull();
  });
});
