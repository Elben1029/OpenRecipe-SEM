import { and, asc, eq } from "drizzle-orm";
import { createDb, schema } from "@/db/client";
import { buildSafeFtsQuery } from "@/db/fts";
import type { CategoryType, RecipeDifficulty } from "@/db/schema";
import type { RecipeCardItem } from "@/components/shared/recipe-card";
import { getRecipeImageUrl } from "@/lib/media-validation";

export interface PublicCategorySummary {
  id: string;
  name: string;
  slug: string;
  type: CategoryType;
  description: string | null;
  recipeCount: number;
}

export interface ExploreFilters {
  q?: string;
  category?: string;
  difficulty?: RecipeDifficulty;
  maxTime?: number;
  language?: string;
  sort?: "latest" | "relevance";
  page?: number;
  pageSize?: number;
}

export interface PaginatedRecipesResult {
  items: RecipeCardItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PublicRecipeDetail {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  prepTime: number | null;
  cookTime: number | null;
  totalMinutes: number | null;
  servings: number | null;
  difficulty: RecipeDifficulty | null;
  language: string;
  origin: string | null;
  tips: string | null;
  allergenNotes: string | null;
  sourceCredit: string | null;
  sourceUrl: string | null;
  publishedAt: number | null;
  updatedAt: number;
  author: {
    username: string;
    displayName: string;
    avatarKey: string | null;
  };
  categories: Array<{ id: string; name: string; slug: string; type: CategoryType }>;
  ingredients: Array<{
    id: string;
    name: string;
    quantity: number | null;
    unit: string | null;
    quantityText: string | null;
    notes: string | null;
    isOptional: boolean;
  }>;
  steps: Array<{
    id: string;
    stepNumber: number;
    instruction: string;
    durationSeconds: number | null;
  }>;
  coverImage: { url: string; altText: string; width: number; height: number } | null;
  galleryImages: Array<{ id: string; url: string; altText: string; width: number; height: number }>;
}

interface RawRecipeCardRow {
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

function mapRawRowToCard(row: RawRecipeCardRow): RecipeCardItem {
  const totalMinutes =
    row.prep_time != null || row.cook_time != null
      ? (row.prep_time ?? 0) + (row.cook_time ?? 0)
      : null;

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    imageUrl: row.cover_key ? getRecipeImageUrl(row.cover_key) : null,
    imageAlt: row.cover_alt || row.title,
    totalMinutes,
    difficulty: row.difficulty,
    servings: row.servings,
    contributorName: row.contributor_name,
    categoryLabel: row.primary_category,
  };
}

export async function listPublicCategoriesWithCounts(
  d1: D1Database,
): Promise<PublicCategorySummary[]> {
  const { results } = await d1
    .prepare(
      `SELECT
        c.id, c.name, c.slug, c.type, c.description,
        COUNT(DISTINCT CASE WHEN r.status = 'published' AND p.status = 'active' THEN r.id END) AS recipe_count
       FROM categories c
       LEFT JOIN recipe_categories rc ON rc.category_id = c.id
       LEFT JOIN recipes r ON r.id = rc.recipe_id
       LEFT JOIN profiles p ON p.user_id = r.author_id
       WHERE c.is_active = 1
       GROUP BY c.id
       ORDER BY c.type ASC, c.name ASC`,
    )
    .all<{
      id: string;
      name: string;
      slug: string;
      type: CategoryType;
      description: string | null;
      recipe_count: number;
    }>();

  return results.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    type: r.type,
    description: r.description,
    recipeCount: Number(r.recipe_count ?? 0),
  }));
}

export async function explorePublishedRecipes(
  d1: D1Database,
  filters: ExploreFilters = {},
): Promise<PaginatedRecipesResult> {
  const pageSize = Math.min(Math.max(Math.trunc(filters.pageSize ?? 12), 1), 24);
  const page = Math.max(Math.trunc(filters.page ?? 1), 1);
  const offset = (page - 1) * pageSize;

  const rawQuery = filters.q?.trim() ?? "";
  const ftsExpr = rawQuery.length > 0 ? buildSafeFtsQuery(rawQuery) : null;

  // If user typed only punctuation/operators that stripped to empty tokens, return 0 matches safely (DISC-04)
  if (rawQuery.length > 0 && !ftsExpr) {
    return { items: [], total: 0, page, pageSize, totalPages: 1 };
  }

  const joins: string[] = ["INNER JOIN profiles p ON p.user_id = r.author_id"];
  const whereClauses: string[] = ["r.status = 'published'", "p.status = 'active'"];
  const bindings: unknown[] = [];

  if (ftsExpr) {
    joins.push("INNER JOIN recipes_fts ON recipes_fts.recipe_id = r.id");
    whereClauses.push("recipes_fts MATCH ?");
    bindings.push(ftsExpr);
  }

  if (filters.category) {
    whereClauses.push(
      `EXISTS (
        SELECT 1
        FROM recipe_categories rc_filter
        INNER JOIN categories c_filter ON c_filter.id = rc_filter.category_id
        WHERE rc_filter.recipe_id = r.id
          AND c_filter.slug = ?
          AND c_filter.is_active = 1
      )`,
    );
    bindings.push(filters.category.trim().toLowerCase());
  }

  if (filters.difficulty) {
    whereClauses.push("r.difficulty = ?");
    bindings.push(filters.difficulty);
  }

  if (filters.maxTime != null && Number.isFinite(filters.maxTime) && filters.maxTime > 0) {
    whereClauses.push("(COALESCE(r.prep_time, 0) + COALESCE(r.cook_time, 0)) <= ?");
    bindings.push(Math.trunc(filters.maxTime));
  }

  if (filters.language) {
    whereClauses.push("r.language = ?");
    bindings.push(filters.language.trim().toLowerCase());
  }

  const joinSql = joins.join(" ");
  const whereSql = whereClauses.join(" AND ");

  const countRow = await d1
    .prepare(`SELECT COUNT(*) AS total FROM recipes r ${joinSql} WHERE ${whereSql}`)
    .bind(...bindings)
    .first<{ total: number }>();

  const total = Number(countRow?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const orderSql =
    ftsExpr && filters.sort === "relevance"
      ? "bm25(recipes_fts) ASC, r.published_at DESC, r.id ASC"
      : "r.published_at DESC, r.id ASC";

  const { results } = await d1
    .prepare(
      `SELECT
        r.id, r.slug, r.title, r.description, r.prep_time, r.cook_time,
        r.servings, r.difficulty,
        p.display_name AS contributor_name,
        (SELECT ri.object_key FROM recipe_images ri WHERE ri.recipe_id = r.id AND ri.image_type = 'cover' LIMIT 1) AS cover_key,
        (SELECT ri.alt_text FROM recipe_images ri WHERE ri.recipe_id = r.id AND ri.image_type = 'cover' LIMIT 1) AS cover_alt,
        (SELECT c.name FROM recipe_categories rc2 INNER JOIN categories c ON c.id = rc2.category_id WHERE rc2.recipe_id = r.id AND c.is_active = 1 ORDER BY c.type ASC, c.name ASC LIMIT 1) AS primary_category
       FROM recipes r
       ${joinSql}
       WHERE ${whereSql}
       ORDER BY ${orderSql}
       LIMIT ? OFFSET ?`,
    )
    .bind(...bindings, pageSize, offset)
    .all<RawRecipeCardRow>();

  return {
    items: results.map(mapRawRowToCard),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getHomepageData(d1: D1Database) {
  const [categories, latest] = await Promise.all([
    listPublicCategoriesWithCounts(d1),
    explorePublishedRecipes(d1, { sort: "latest", page: 1, pageSize: 8 }),
  ]);
  return {
    categories,
    latestRecipes: latest.items,
  };
}

export async function getCategoryBySlug(
  d1: D1Database,
  slug: string,
): Promise<PublicCategorySummary | null> {
  const all = await listPublicCategoriesWithCounts(d1);
  return all.find((c) => c.slug === slug.trim().toLowerCase()) ?? null;
}

export async function getPublishedRecipeBySlug(
  d1: D1Database,
  rawSlug: string,
): Promise<PublicRecipeDetail | null> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return null;

  const db = createDb(d1);

  const recipeRows = await db
    .select({
      id: schema.recipes.id,
      slug: schema.recipes.slug,
      title: schema.recipes.title,
      description: schema.recipes.description,
      prepTime: schema.recipes.prepTime,
      cookTime: schema.recipes.cookTime,
      servings: schema.recipes.servings,
      difficulty: schema.recipes.difficulty,
      language: schema.recipes.language,
      origin: schema.recipes.origin,
      tips: schema.recipes.tips,
      allergenNotes: schema.recipes.allergenNotes,
      sourceCredit: schema.recipes.sourceCredit,
      sourceUrl: schema.recipes.sourceUrl,
      publishedAt: schema.recipes.publishedAt,
      updatedAt: schema.recipes.updatedAt,
      authorUsername: schema.profiles.username,
      authorDisplayName: schema.profiles.displayName,
      authorAvatarKey: schema.profiles.avatarKey,
    })
    .from(schema.recipes)
    .innerJoin(schema.profiles, eq(schema.recipes.authorId, schema.profiles.userId))
    .where(
      and(
        eq(schema.recipes.slug, slug),
        eq(schema.recipes.status, "published"),
        eq(schema.profiles.status, "active"),
      ),
    )
    .limit(1);

  const row = recipeRows[0];
  if (!row) {
    return null;
  }

  const [ingRows, stepRows, catRows, imgRows] = await Promise.all([
    db
      .select({
        id: schema.recipeIngredients.id,
        name: schema.ingredients.name,
        quantity: schema.recipeIngredients.quantity,
        unit: schema.recipeIngredients.unit,
        quantityText: schema.recipeIngredients.quantityText,
        notes: schema.recipeIngredients.notes,
        isOptional: schema.recipeIngredients.isOptional,
      })
      .from(schema.recipeIngredients)
      .innerJoin(
        schema.ingredients,
        eq(schema.recipeIngredients.ingredientId, schema.ingredients.id),
      )
      .where(eq(schema.recipeIngredients.recipeId, row.id))
      .orderBy(asc(schema.recipeIngredients.sortOrder)),
    db
      .select({
        id: schema.recipeSteps.id,
        stepNumber: schema.recipeSteps.stepNumber,
        instruction: schema.recipeSteps.instruction,
        durationSeconds: schema.recipeSteps.durationSeconds,
      })
      .from(schema.recipeSteps)
      .where(eq(schema.recipeSteps.recipeId, row.id))
      .orderBy(asc(schema.recipeSteps.stepNumber)),
    db
      .select({
        id: schema.categories.id,
        name: schema.categories.name,
        slug: schema.categories.slug,
        type: schema.categories.type,
      })
      .from(schema.recipeCategories)
      .innerJoin(schema.categories, eq(schema.recipeCategories.categoryId, schema.categories.id))
      .where(and(eq(schema.recipeCategories.recipeId, row.id), eq(schema.categories.isActive, 1)))
      .orderBy(asc(schema.categories.type), asc(schema.categories.name)),
    db
      .select({
        id: schema.recipeImages.id,
        objectKey: schema.recipeImages.objectKey,
        imageType: schema.recipeImages.imageType,
        altText: schema.recipeImages.altText,
        width: schema.recipeImages.width,
        height: schema.recipeImages.height,
      })
      .from(schema.recipeImages)
      .where(eq(schema.recipeImages.recipeId, row.id))
      .orderBy(asc(schema.recipeImages.sortOrder)),
  ]);

  const coverRow = imgRows.find((i) => i.imageType === "cover") ?? null;
  const galleryRows = imgRows.filter((i) => i.imageType === "gallery");
  const totalMinutes =
    row.prepTime != null || row.cookTime != null ? (row.prepTime ?? 0) + (row.cookTime ?? 0) : null;

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    prepTime: row.prepTime,
    cookTime: row.cookTime,
    totalMinutes,
    servings: row.servings,
    difficulty: row.difficulty,
    language: row.language,
    origin: row.origin,
    tips: row.tips,
    allergenNotes: row.allergenNotes,
    sourceCredit: row.sourceCredit,
    sourceUrl: row.sourceUrl,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    author: {
      username: row.authorUsername,
      displayName: row.authorDisplayName,
      avatarKey: row.authorAvatarKey,
    },
    categories: catRows,
    ingredients: ingRows.map((i) => ({
      ...i,
      isOptional: i.isOptional === 1,
    })),
    steps: stepRows,
    coverImage: coverRow
      ? {
          url: getRecipeImageUrl(coverRow.objectKey),
          altText: coverRow.altText || row.title,
          width: coverRow.width,
          height: coverRow.height,
        }
      : null,
    galleryImages: galleryRows.map((g) => ({
      id: g.id,
      url: getRecipeImageUrl(g.objectKey),
      altText: g.altText || row.title,
      width: g.width,
      height: g.height,
    })),
  };
}

export async function listPublishedSlugsForSitemap(d1: D1Database) {
  const db = createDb(d1);
  const [recipeRows, categoryRows] = await Promise.all([
    db
      .select({ slug: schema.recipes.slug, updatedAt: schema.recipes.updatedAt })
      .from(schema.recipes)
      .innerJoin(schema.profiles, eq(schema.recipes.authorId, schema.profiles.userId))
      .where(and(eq(schema.recipes.status, "published"), eq(schema.profiles.status, "active")))
      .limit(5000),
    db
      .select({ slug: schema.categories.slug })
      .from(schema.categories)
      .where(eq(schema.categories.isActive, 1)),
  ]);

  return {
    recipes: recipeRows,
    categories: categoryRows,
  };
}
