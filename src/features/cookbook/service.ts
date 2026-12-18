import { and, eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import type { RecipeDifficulty } from "@/db/schema";
import type { RecipeCardItem } from "@/components/shared/recipe-card";
import type { ViewerProfile } from "@/features/profiles/service";
import { getRecipeImageUrl } from "@/lib/media-validation";

export type CookbookMutationResult = { ok: true; saved: boolean } | { ok: false; message: string };

export async function saveRecipeToCookbook(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
): Promise<CookbookMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, message: "Suspended accounts cannot save recipes." };
  }

  const db = createDb(d1);
  const rows = await db
    .select({ id: schema.recipes.id })
    .from(schema.recipes)
    .innerJoin(schema.profiles, eq(schema.recipes.authorId, schema.profiles.userId))
    .where(
      and(
        eq(schema.recipes.id, recipeId),
        eq(schema.recipes.status, "published"),
        eq(schema.profiles.status, "active"),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    return { ok: false, message: "Only published recipes can be saved to your cookbook." };
  }

  const now = Math.floor(Date.now() / 1000);
  await d1
    .prepare(
      "INSERT OR IGNORE INTO saved_recipes (user_id, recipe_id, created_at) VALUES (?, ?, ?)",
    )
    .bind(actor.userId, recipeId, now)
    .run();

  return { ok: true, saved: true };
}

export async function removeRecipeFromCookbook(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
): Promise<CookbookMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, message: "Suspended accounts cannot modify cookbook bookmarks." };
  }

  await d1
    .prepare("DELETE FROM saved_recipes WHERE user_id = ? AND recipe_id = ?")
    .bind(actor.userId, recipeId)
    .run();

  return { ok: true, saved: false };
}

export async function isRecipeSavedByUser(
  d1: D1Database,
  userId: string,
  recipeId: string,
): Promise<boolean> {
  const row = await d1
    .prepare("SELECT 1 AS found FROM saved_recipes WHERE user_id = ? AND recipe_id = ? LIMIT 1")
    .bind(userId, recipeId)
    .first<{ found: number }>();

  return Boolean(row?.found);
}

interface RawSavedRecipeRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  prep_time: number | null;
  cook_time: number | null;
  servings: number | null;
  difficulty: RecipeDifficulty | null;
  contributor_name: string;
  cover_key: string | null;
  cover_alt: string | null;
  primary_category: string | null;
}

/**
 * Lists the member's saved recipes, strictly excluding unpublished, hidden,
 * deleted, or suspended-author recipes (BOOK-03, BOOK-04).
 */
export async function listCookbookRecipes(
  d1: D1Database,
  actor: ViewerProfile,
  rawQuery?: string,
): Promise<RecipeCardItem[]> {
  const trimmed = rawQuery?.trim() ?? "";
  const bindings: unknown[] = [actor.userId];
  let searchSql = "";

  if (trimmed.length > 0) {
    const likePattern = `%${trimmed.toLowerCase()}%`;
    searchSql = "AND (LOWER(r.title) LIKE ? OR LOWER(COALESCE(r.description, '')) LIKE ?)";
    bindings.push(likePattern, likePattern);
  }

  const { results } = await d1
    .prepare(
      `SELECT
        r.id, r.slug, r.title, r.description, r.prep_time, r.cook_time,
        r.servings, r.difficulty,
        p.display_name AS contributor_name,
        (SELECT ri.object_key FROM recipe_images ri WHERE ri.recipe_id = r.id AND ri.image_type = 'cover' LIMIT 1) AS cover_key,
        (SELECT ri.alt_text FROM recipe_images ri WHERE ri.recipe_id = r.id AND ri.image_type = 'cover' LIMIT 1) AS cover_alt,
        (SELECT c.name FROM recipe_categories rc2 INNER JOIN categories c ON c.id = rc2.category_id WHERE rc2.recipe_id = r.id AND c.is_active = 1 ORDER BY c.type ASC, c.name ASC LIMIT 1) AS primary_category
       FROM saved_recipes sr
       INNER JOIN recipes r ON r.id = sr.recipe_id
       INNER JOIN profiles p ON p.user_id = r.author_id
       WHERE sr.user_id = ?
         AND r.status = 'published'
         AND p.status = 'active'
         ${searchSql}
       ORDER BY sr.created_at DESC, r.id ASC
       LIMIT 100`,
    )
    .bind(...bindings)
    .all<RawSavedRecipeRow>();

  return results.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    imageUrl: row.cover_key ? getRecipeImageUrl(row.cover_key) : null,
    imageAlt: row.cover_alt || row.title,
    totalMinutes:
      row.prep_time != null || row.cook_time != null
        ? (row.prep_time ?? 0) + (row.cook_time ?? 0)
        : null,
    difficulty: row.difficulty,
    servings: row.servings,
    contributorName: row.contributor_name,
    categoryLabel: row.primary_category,
  }));
}
