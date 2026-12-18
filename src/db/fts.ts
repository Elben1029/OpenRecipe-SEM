export interface FtsRecipeDocument {
  recipeId: string;
  title: string;
  description: string | null;
  ingredientNames: string[];
}

/**
 * Converts arbitrary user search input into a safe, prefix-enabled SQLite FTS5 MATCH expression.
 * Strips FTS5 syntax operators and quotes each token so malformed inputs never cause SQL/FTS errors.
 * Returns null when no searchable tokens remain.
 */
export function buildSafeFtsQuery(rawQuery: string): string | null {
  const tokens = rawQuery
    .normalize("NFKC")
    .trim()
    .split(/[\s,;/|]+/)
    .map((token) => token.replace(/[^\p{L}\p{N}-]/gu, ""))
    .filter((token) => token.length > 0)
    .slice(0, 10);

  if (tokens.length === 0) {
    return null;
  }

  return tokens.map((token) => `"${token.replace(/"/g, '""')}"*`).join(" AND ");
}

/**
 * Builds D1 prepared statements to remove a recipe from `recipes_fts`.
 * Designed to be included in the same `d1.batch([...])` as recipe mutations.
 */
export function buildFtsDeleteStatement(d1: D1Database, recipeId: string): D1PreparedStatement {
  return d1.prepare("DELETE FROM recipes_fts WHERE recipe_id = ?").bind(recipeId);
}

/**
 * Builds D1 prepared statements to atomically replace a published recipe's FTS5 row.
 * Include both statements inside the same `d1.batch([...])` as the recipe publish/edit mutation.
 */
export function buildFtsUpsertStatements(
  d1: D1Database,
  doc: FtsRecipeDocument,
): [D1PreparedStatement, D1PreparedStatement] {
  const ingredientText = doc.ingredientNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0)
    .join(" ");

  return [
    buildFtsDeleteStatement(d1, doc.recipeId),
    d1
      .prepare(
        "INSERT INTO recipes_fts (recipe_id, title, description, ingredient_names) VALUES (?, ?, ?, ?)",
      )
      .bind(doc.recipeId, doc.title, doc.description ?? "", ingredientText),
  ];
}

export interface FtsSearchHit {
  id: string;
  title: string;
  slug: string;
  rank: number;
}

/**
 * Searches published recipes using FTS5 BM25 ranking while joining authoritatively
 * against `recipes.status = 'published'` so stale FTS rows can never leak drafts,
 * hidden recipes, or deleted recipes.
 */
export async function searchPublishedRecipesFts(
  d1: D1Database,
  rawQuery: string,
  limit = 24,
  offset = 0,
): Promise<FtsSearchHit[]> {
  const matchExpr = buildSafeFtsQuery(rawQuery);
  if (!matchExpr) {
    return [];
  }

  const safeLimit = Math.min(Math.max(Math.trunc(limit), 1), 48);
  const safeOffset = Math.max(Math.trunc(offset), 0);

  const { results } = await d1
    .prepare(
      `SELECT r.id, r.title, r.slug, bm25(recipes_fts) AS rank
       FROM recipes_fts
       INNER JOIN recipes r ON r.id = recipes_fts.recipe_id
       WHERE recipes_fts MATCH ?
         AND r.status = 'published'
       ORDER BY rank ASC, r.published_at DESC, r.id ASC
       LIMIT ? OFFSET ?`,
    )
    .bind(matchExpr, safeLimit, safeOffset)
    .all<FtsSearchHit>();

  return results;
}
