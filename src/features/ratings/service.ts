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