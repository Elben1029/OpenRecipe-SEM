export async function getRateableRecipe(d1: D1Database, recipeId: string) {
  return d1
    .prepare(
      `SELECT r.id, r.slug
       FROM recipes AS r
       JOIN profiles AS p ON p.user_id = r.author_id
       WHERE r.id = ?
         AND r.status = 'published'
         AND r.deleted_at IS NULL
         AND p.status = 'active'`,
    )
    .bind(recipeId)
    .first<{ id: string; slug: string }>();
}

export async function saveRating(
  d1: D1Database,
  userId: string,
  recipeId: string,
  score: number,
) {
  await d1
    .prepare(
      `INSERT INTO recipe_ratings (user_id, recipe_id, score)
       VALUES (?, ?, ?)
       ON CONFLICT (user_id, recipe_id) DO UPDATE SET
         score = excluded.score,
         updated_at = unixepoch()`,
    )
    .bind(userId, recipeId, score)
    .run();
}

export async function getRatingSummary(
  d1: D1Database,
  recipeId: string,
) {
  const result = await d1
    .prepare(
      `SELECT AVG(score) AS average,
              COUNT(*) AS count
       FROM recipe_ratings
       WHERE recipe_id = ?`,
    )
    .bind(recipeId)
    .first<{ average: number | null; count: number }>();

  return {
    average: result?.average ?? null,
    count: result?.count ?? 0,
  };
}

export async function getMemberRating(
  d1: D1Database,
  userId: string,
  recipeId: string,
) {
  const result = await d1
    .prepare(
      `SELECT score
       FROM recipe_ratings
       WHERE user_id = ? AND recipe_id = ?`,
    )
    .bind(userId, recipeId)
    .first<{ score: 1 | 2 | 3 | 4 | 5 }>();

  return result?.score ?? null;
}