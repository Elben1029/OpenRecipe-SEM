import { and, eq } from "drizzle-orm";
import { createDb, schema, type AppDb } from "@/db/client";
import type { ViewerProfile } from "@/features/profiles/service";
import {
  getAvatarUrl,
  getRecipeImageUrl,
  MAX_GALLERY_IMAGES,
  validateImageBytes,
} from "@/lib/media-validation";
import { deleteR2Object, enqueueStorageCleanup, putR2Object } from "@/lib/storage";

export interface MediaServiceDeps {
  d1: D1Database;
  recipeImagesBucket: R2Bucket;
  avatarsBucket: R2Bucket;
}

export interface UploadedRecipeImage {
  id: string;
  objectKey: string;
  url: string;
  imageType: "cover" | "gallery";
  altText: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

export type MediaResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      message: string;
    };

async function safeDeleteOrEnqueue(
  d1: D1Database,
  bucket: R2Bucket,
  bucketName: "recipe_images" | "avatars",
  objectKey: string,
  reason: string,
): Promise<void> {
  try {
    await deleteR2Object(bucket, objectKey);
  } catch (err) {
    await enqueueStorageCleanup(d1, {
      bucket: bucketName,
      objectKey,
      reason,
      lastError: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function uploadRecipeImage(
  deps: MediaServiceDeps,
  actor: ViewerProfile,
  params: {
    recipeId: string;
    imageType: "cover" | "gallery";
    altText?: string;
    bytes: Uint8Array;
    declaredMimeType?: string | null;
  },
): Promise<MediaResult<UploadedRecipeImage>> {
  if (actor.status !== "active") {
    return { ok: false, status: 403, message: "Suspended accounts cannot upload images." };
  }

  const validation = validateImageBytes(params.bytes, params.declaredMimeType);
  if (!validation.ok) {
    return { ok: false, status: 400, message: validation.message };
  }

  const db = createDb(deps.d1);
  const recipeRows = await db
    .select({
      id: schema.recipes.id,
      authorId: schema.recipes.authorId,
      status: schema.recipes.status,
    })
    .from(schema.recipes)
    .where(eq(schema.recipes.id, params.recipeId))
    .limit(1);

  const recipe = recipeRows[0];
  if (!recipe || recipe.status === "deleted") {
    return { ok: false, status: 404, message: "Recipe not found." };
  }
  if (recipe.authorId !== actor.userId) {
    return { ok: false, status: 403, message: "You can only upload images to your own recipes." };
  }
  if (recipe.status === "hidden") {
    return {
      ok: false,
      status: 403,
      message: "Moderator-hidden recipes cannot be modified until reviewed.",
    };
  }

  const existingImages = await db
    .select({
      id: schema.recipeImages.id,
      objectKey: schema.recipeImages.objectKey,
      imageType: schema.recipeImages.imageType,
      sortOrder: schema.recipeImages.sortOrder,
    })
    .from(schema.recipeImages)
    .where(eq(schema.recipeImages.recipeId, recipe.id));

  if (params.imageType === "gallery") {
    const galleryCount = existingImages.filter((i) => i.imageType === "gallery").length;
    if (galleryCount >= MAX_GALLERY_IMAGES) {
      return {
        ok: false,
        status: 400,
        message: `You can attach up to ${MAX_GALLERY_IMAGES} extra gallery photos per recipe.`,
      };
    }
  }

  const previousCover =
    params.imageType === "cover"
      ? (existingImages.find((i) => i.imageType === "cover") ?? null)
      : null;

  const imageId = crypto.randomUUID();
  const objectKey = `${actor.userId}/${recipe.id}/${imageId}.${validation.info.extension}`;
  const altText = (params.altText ?? "").trim().slice(0, 180);
  const sortOrder =
    params.imageType === "cover"
      ? 0
      : existingImages.filter((i) => i.imageType === "gallery").length + 1;
  const now = Math.floor(Date.now() / 1000);

  // Step 1: Upload to private R2 bucket
  await putR2Object(deps.recipeImagesBucket, objectKey, params.bytes, {
    contentType: validation.info.mimeType,
    customMetadata: {
      recipeId: recipe.id,
      ownerId: actor.userId,
      imageType: params.imageType,
    },
  });

  // Step 2: Persist metadata in D1 (compensate R2 upload if D1 fails — MED-04)
  try {
    const stmts: D1PreparedStatement[] = [];
    if (previousCover) {
      stmts.push(
        deps.d1
          .prepare("DELETE FROM recipe_images WHERE id = ? AND recipe_id = ?")
          .bind(previousCover.id, recipe.id),
      );
    }
    stmts.push(
      deps.d1
        .prepare(
          `INSERT INTO recipe_images (
            id, recipe_id, step_id, object_key, image_type, alt_text,
            mime_type, size_bytes, width, height, sort_order, created_at
          ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          imageId,
          recipe.id,
          objectKey,
          params.imageType,
          altText,
          validation.info.mimeType,
          validation.info.sizeBytes,
          validation.info.width,
          validation.info.height,
          sortOrder,
          now,
        ),
    );
    await deps.d1.batch(stmts);
  } catch (err) {
    await safeDeleteOrEnqueue(
      deps.d1,
      deps.recipeImagesBucket,
      "recipe_images",
      objectKey,
      "d1_metadata_insert_failed",
    );
    return {
      ok: false,
      status: 500,
      message:
        err instanceof Error
          ? "Could not save photo metadata. The upload was rolled back."
          : "Could not save photo metadata.",
    };
  }

  // Step 3: Clean up replaced cover object only AFTER D1 replacement succeeded (MED-03)
  if (previousCover) {
    await safeDeleteOrEnqueue(
      deps.d1,
      deps.recipeImagesBucket,
      "recipe_images",
      previousCover.objectKey,
      "replaced_cover_cleanup",
    );
  }

  return {
    ok: true,
    data: {
      id: imageId,
      objectKey,
      url: getRecipeImageUrl(objectKey),
      imageType: params.imageType,
      altText,
      mimeType: validation.info.mimeType,
      sizeBytes: validation.info.sizeBytes,
      width: validation.info.width,
      height: validation.info.height,
    },
  };
}

export async function deleteRecipeImage(
  deps: MediaServiceDeps,
  actor: ViewerProfile,
  imageId: string,
): Promise<MediaResult<{ id: string }>> {
  if (actor.status !== "active") {
    return { ok: false, status: 403, message: "Suspended accounts cannot remove images." };
  }

  const db = createDb(deps.d1);
  const rows = await db
    .select({
      id: schema.recipeImages.id,
      objectKey: schema.recipeImages.objectKey,
      imageType: schema.recipeImages.imageType,
      recipeId: schema.recipes.id,
      authorId: schema.recipes.authorId,
      recipeStatus: schema.recipes.status,
    })
    .from(schema.recipeImages)
    .innerJoin(schema.recipes, eq(schema.recipeImages.recipeId, schema.recipes.id))
    .where(eq(schema.recipeImages.id, imageId))
    .limit(1);

  const img = rows[0];
  if (!img || img.recipeStatus === "deleted") {
    return { ok: false, status: 404, message: "Image not found." };
  }
  if (img.authorId !== actor.userId) {
    return { ok: false, status: 403, message: "You can only remove images from your own recipes." };
  }
  if (img.recipeStatus === "hidden") {
    return { ok: false, status: 403, message: "Moderator-hidden recipes cannot be modified." };
  }
  if (img.imageType === "cover" && img.recipeStatus === "published") {
    return {
      ok: false,
      status: 400,
      message: "Published recipes require a cover photo. Upload a replacement cover instead.",
    };
  }

  await db.delete(schema.recipeImages).where(eq(schema.recipeImages.id, img.id));
  await safeDeleteOrEnqueue(
    deps.d1,
    deps.recipeImagesBucket,
    "recipe_images",
    img.objectKey,
    "recipe_image_deleted",
  );

  return { ok: true, data: { id: img.id } };
}

export async function uploadUserAvatar(
  deps: MediaServiceDeps,
  actor: ViewerProfile,
  params: {
    bytes: Uint8Array;
    declaredMimeType?: string | null;
  },
): Promise<MediaResult<{ avatarKey: string; url: string }>> {
  if (actor.status !== "active") {
    return { ok: false, status: 403, message: "Suspended accounts cannot update avatars." };
  }

  const validation = validateImageBytes(params.bytes, params.declaredMimeType);
  if (!validation.ok) {
    return { ok: false, status: 400, message: validation.message };
  }

  const db = createDb(deps.d1);
  const existingRows = await db
    .select({ avatarKey: schema.profiles.avatarKey })
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, actor.userId))
    .limit(1);

  const oldKey = existingRows[0]?.avatarKey ?? null;
  const newKey = `${actor.userId}/${crypto.randomUUID()}.${validation.info.extension}`;
  const now = Math.floor(Date.now() / 1000);

  await putR2Object(deps.avatarsBucket, newKey, params.bytes, {
    contentType: validation.info.mimeType,
    customMetadata: { ownerId: actor.userId },
  });

  try {
    await db
      .update(schema.profiles)
      .set({ avatarKey: newKey, updatedAt: now })
      .where(and(eq(schema.profiles.userId, actor.userId), eq(schema.profiles.status, "active")));
  } catch {
    await safeDeleteOrEnqueue(
      deps.d1,
      deps.avatarsBucket,
      "avatars",
      newKey,
      "d1_avatar_update_failed",
    );
    return { ok: false, status: 500, message: "Could not save profile photo." };
  }

  if (oldKey) {
    await safeDeleteOrEnqueue(
      deps.d1,
      deps.avatarsBucket,
      "avatars",
      oldKey,
      "replaced_avatar_cleanup",
    );
  }

  return { ok: true, data: { avatarKey: newKey, url: getAvatarUrl(newKey) } };
}

export type ImageAccessDecision =
  { allowed: true; cacheControl: string; mimeType: string } | { allowed: false };

/**
 * Visibility-aware access control for private R2 recipe images (MED-05, MED-06).
 * - Published recipes: publicly readable with short revalidated cache.
 * - Draft / hidden recipes: owner or active admin only, strictly `private, no-store`.
 * - Deleted / unknown: denied (`404`).
 */
export async function authorizeRecipeImageRead(
  db: AppDb,
  viewer: ViewerProfile | null,
  objectKey: string,
): Promise<ImageAccessDecision> {
  const rows = await db
    .select({
      mimeType: schema.recipeImages.mimeType,
      authorId: schema.recipes.authorId,
      recipeStatus: schema.recipes.status,
    })
    .from(schema.recipeImages)
    .innerJoin(schema.recipes, eq(schema.recipeImages.recipeId, schema.recipes.id))
    .where(eq(schema.recipeImages.objectKey, objectKey))
    .limit(1);

  const record = rows[0];
  if (!record || record.recipeStatus === "deleted") {
    return { allowed: false };
  }

  if (record.recipeStatus === "published") {
    return {
      allowed: true,
      cacheControl: "public, max-age=60, must-revalidate",
      mimeType: record.mimeType,
    };
  }

  // Draft or hidden: strictly owner or active admin
  if (
    viewer &&
    viewer.status === "active" &&
    (viewer.userId === record.authorId || viewer.role === "admin")
  ) {
    return {
      allowed: true,
      cacheControl: "private, no-store, max-age=0",
      mimeType: record.mimeType,
    };
  }

  return { allowed: false };
}

export async function authorizeAvatarRead(
  db: AppDb,
  objectKey: string,
): Promise<{ allowed: boolean; cacheControl: string }> {
  const rows = await db
    .select({ userId: schema.profiles.userId })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.avatarKey, objectKey), eq(schema.profiles.status, "active")))
    .limit(1);

  if (rows.length === 0) {
    return { allowed: false, cacheControl: "private, no-store" };
  }
  return { allowed: true, cacheControl: "public, max-age=300, must-revalidate" };
}
