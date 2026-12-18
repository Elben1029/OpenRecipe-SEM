import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { createDb, schema, type AppDb } from "@/db/client";
import { buildFtsDeleteStatement, buildFtsUpsertStatements } from "@/db/fts";
import type { CategoryType, RecipeDifficulty, RecipeStatus } from "@/db/schema";
import type { ViewerProfile } from "@/features/profiles/service";
import {
  normalizeIngredientName,
  recipeDraftSchema,
  recipePublishValidationSchema,
  slugifyRecipeTitle,
  type ParsedRecipeDraft,
  type RecipeDraftInput,
} from "./validation";

export interface ActiveCategoryOption {
  id: string;
  name: string;
  slug: string;
  type: CategoryType;
}

export interface EditableRecipeData {
  id: string;
  slug: string;
  status: RecipeStatus;
  version: number;
  title: string;
  description: string;
  prepTime: number | null;
  cookTime: number | null;
  servings: number | null;
  difficulty: RecipeDifficulty | null;
  language: string;
  origin: string;
  tips: string;
  allergenNotes: string;
  sourceCredit: string;
  sourceUrl: string;
  categoryIds: string[];
  ingredients: Array<{
    name: string;
    quantity: number | null;
    unit: string;
    quantityText: string;
    notes: string;
    isOptional: boolean;
  }>;
  steps: Array<{
    instruction: string;
    durationSeconds: number | null;
  }>;
  images: Array<{
    id: string;
    objectKey: string;
    imageType: "cover" | "gallery" | "step";
    altText: string;
  }>;
}

export interface MyRecipeSummary {
  id: string;
  slug: string;
  title: string;
  status: RecipeStatus;
  version: number;
  updatedAt: number;
  publishedAt: number | null;
  difficulty: RecipeDifficulty | null;
}

export type RecipeMutationResult<
  T = { id: string; slug: string; version: number; status: RecipeStatus },
> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "VALIDATION_ERROR"
        | "VERSION_CONFLICT"
        | "HIDDEN_BY_MODERATION"
        | "MISSING_COVER_IMAGE";
      message: string;
      fieldErrors?: Record<string, string>;
    };

export async function listActiveCategories(db: AppDb): Promise<ActiveCategoryOption[]> {
  return db
    .select({
      id: schema.categories.id,
      name: schema.categories.name,
      slug: schema.categories.slug,
      type: schema.categories.type,
    })
    .from(schema.categories)
    .where(eq(schema.categories.isActive, 1))
    .orderBy(asc(schema.categories.type), asc(schema.categories.name));
}

export async function listMyRecipes(
  db: AppDb,
  actor: ViewerProfile,
  statusFilter: "all" | "published" | "draft" | "hidden" = "all",
): Promise<MyRecipeSummary[]> {
  const conditions = [
    eq(schema.recipes.authorId, actor.userId),
    ne(schema.recipes.status, "deleted"),
  ];
  if (statusFilter !== "all") {
    conditions.push(eq(schema.recipes.status, statusFilter));
  }

  return db
    .select({
      id: schema.recipes.id,
      slug: schema.recipes.slug,
      title: schema.recipes.title,
      status: schema.recipes.status,
      version: schema.recipes.version,
      updatedAt: schema.recipes.updatedAt,
      publishedAt: schema.recipes.publishedAt,
      difficulty: schema.recipes.difficulty,
    })
    .from(schema.recipes)
    .where(and(...conditions))
    .orderBy(desc(schema.recipes.updatedAt), desc(schema.recipes.id))
    .limit(100);
}

export async function getOwnedRecipeForEdit(
  db: AppDb,
  actor: ViewerProfile,
  recipeId: string,
): Promise<EditableRecipeData | null> {
  const recipeRows = await db
    .select()
    .from(schema.recipes)
    .where(
      and(
        eq(schema.recipes.id, recipeId),
        eq(schema.recipes.authorId, actor.userId),
        ne(schema.recipes.status, "deleted"),
      ),
    )
    .limit(1);

  const recipe = recipeRows[0];
  if (!recipe) {
    return null;
  }

  const [ingRows, stepRows, catRows, imgRows] = await Promise.all([
    db
      .select({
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
      .where(eq(schema.recipeIngredients.recipeId, recipe.id))
      .orderBy(asc(schema.recipeIngredients.sortOrder)),
    db
      .select({
        instruction: schema.recipeSteps.instruction,
        durationSeconds: schema.recipeSteps.durationSeconds,
      })
      .from(schema.recipeSteps)
      .where(eq(schema.recipeSteps.recipeId, recipe.id))
      .orderBy(asc(schema.recipeSteps.stepNumber)),
    db
      .select({ categoryId: schema.recipeCategories.categoryId })
      .from(schema.recipeCategories)
      .where(eq(schema.recipeCategories.recipeId, recipe.id)),
    db
      .select({
        id: schema.recipeImages.id,
        objectKey: schema.recipeImages.objectKey,
        imageType: schema.recipeImages.imageType,
        altText: schema.recipeImages.altText,
      })
      .from(schema.recipeImages)
      .where(eq(schema.recipeImages.recipeId, recipe.id))
      .orderBy(asc(schema.recipeImages.sortOrder)),
  ]);

  return {
    id: recipe.id,
    slug: recipe.slug,
    status: recipe.status,
    version: recipe.version,
    title: recipe.title,
    description: recipe.description ?? "",
    prepTime: recipe.prepTime,
    cookTime: recipe.cookTime,
    servings: recipe.servings,
    difficulty: recipe.difficulty,
    language: recipe.language,
    origin: recipe.origin ?? "",
    tips: recipe.tips ?? "",
    allergenNotes: recipe.allergenNotes ?? "",
    sourceCredit: recipe.sourceCredit ?? "",
    sourceUrl: recipe.sourceUrl ?? "",
    categoryIds: catRows.map((c) => c.categoryId),
    ingredients: ingRows.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit ?? "",
      quantityText: i.quantityText ?? "",
      notes: i.notes ?? "",
      isOptional: i.isOptional === 1,
    })),
    steps: stepRows.map((s) => ({
      instruction: s.instruction,
      durationSeconds: s.durationSeconds,
    })),
    images: imgRows,
  };
}

async function resolveUniqueSlug(db: AppDb, title: string): Promise<string> {
  const base = slugifyRecipeTitle(title);
  const existing = await db
    .select({ slug: schema.recipes.slug })
    .from(schema.recipes)
    .where(eq(schema.recipes.slug, base))
    .limit(1);

  if (existing.length === 0) {
    return base;
  }
  const suffix = crypto.randomUUID().slice(0, 6);
  return `${base.slice(0, 65)}-${suffix}`;
}

async function resolveCanonicalIngredientIds(
  d1: D1Database,
  db: AppDb,
  items: ParsedRecipeDraft["ingredients"],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (items.length === 0) return map;

  const uniqueNormalized = new Map<string, string>();
  for (const item of items) {
    const norm = normalizeIngredientName(item.name);
    if (norm && !uniqueNormalized.has(norm)) {
      uniqueNormalized.set(norm, item.name.trim());
    }
  }

  const normalizedKeys = Array.from(uniqueNormalized.keys());
  if (normalizedKeys.length === 0) return map;

  const existing = await db
    .select({ id: schema.ingredients.id, normalizedName: schema.ingredients.normalizedName })
    .from(schema.ingredients)
    .where(inArray(schema.ingredients.normalizedName, normalizedKeys));

  for (const row of existing) {
    map.set(row.normalizedName, row.id);
  }

  const now = Math.floor(Date.now() / 1000);
  const insertStmts: D1PreparedStatement[] = [];
  for (const [norm, canonicalName] of uniqueNormalized.entries()) {
    if (!map.has(norm)) {
      const id = crypto.randomUUID();
      insertStmts.push(
        d1
          .prepare(
            "INSERT OR IGNORE INTO ingredients (id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
          )
          .bind(id, canonicalName, norm, now, now),
      );
    }
  }

  if (insertStmts.length > 0) {
    await d1.batch(insertStmts);
    const reloaded = await db
      .select({ id: schema.ingredients.id, normalizedName: schema.ingredients.normalizedName })
      .from(schema.ingredients)
      .where(inArray(schema.ingredients.normalizedName, normalizedKeys));
    for (const row of reloaded) {
      map.set(row.normalizedName, row.id);
    }
  }

  return map;
}

async function validateActiveCategories(
  db: AppDb,
  categoryIds: string[],
  existingCategoryIds: Set<string> = new Set(),
): Promise<boolean> {
  const uniqueIds = Array.from(new Set(categoryIds));
  if (uniqueIds.length === 0) return true;

  const rows = await db
    .select({ id: schema.categories.id, isActive: schema.categories.isActive })
    .from(schema.categories)
    .where(inArray(schema.categories.id, uniqueIds));

  if (rows.length !== uniqueIds.length) {
    return false;
  }

  // Archived categories cannot be newly assigned (FR-06), though already-assigned ones stay valid
  return rows.every((row) => row.isActive === 1 || existingCategoryIds.has(row.id));
}

function extractZodErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

export async function createRecipeDraft(
  d1: D1Database,
  actor: ViewerProfile,
  rawInput: RecipeDraftInput,
): Promise<RecipeMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, code: "FORBIDDEN", message: "Suspended accounts cannot create recipes." };
  }

  const parsed = recipeDraftSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Please fix the highlighted recipe fields.",
      fieldErrors: extractZodErrors(parsed.error.issues),
    };
  }

  const data = parsed.data;
  const db = createDb(d1);

  const uniqueCategoryIds = Array.from(new Set(data.categoryIds));
  const categoriesOk = await validateActiveCategories(db, uniqueCategoryIds);
  if (!categoriesOk) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "One or more selected categories are unavailable or archived.",
      fieldErrors: { categoryIds: "Please choose only active categories." },
    };
  }

  const ingredientIdMap = await resolveCanonicalIngredientIds(d1, db, data.ingredients);
  const recipeId = crypto.randomUUID();
  const slug = await resolveUniqueSlug(db, data.title);
  const now = Math.floor(Date.now() / 1000);

  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(
        `INSERT INTO recipes (
          id, author_id, title, slug, description,
          prep_time, cook_time, servings, difficulty, language, origin,
          tips, allergen_notes, source_credit, source_url,
          status, published_at, deleted_at, created_at, updated_at, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', NULL, NULL, ?, ?, 1)`,
      )
      .bind(
        recipeId,
        actor.userId,
        data.title,
        slug,
        data.description ?? null,
        data.prepTime ?? null,
        data.cookTime ?? null,
        data.servings ?? null,
        data.difficulty ?? null,
        data.language,
        data.origin ?? null,
        data.tips ?? null,
        data.allergenNotes ?? null,
        data.sourceCredit ?? null,
        data.sourceUrl ?? null,
        now,
        now,
      ),
  ];

  data.ingredients.forEach((ing, idx) => {
    const ingId = ingredientIdMap.get(normalizeIngredientName(ing.name));
    if (!ingId) return;
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO recipe_ingredients (
            id, recipe_id, ingredient_id, quantity, unit, quantity_text, notes, is_optional, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          recipeId,
          ingId,
          ing.quantity ?? null,
          ing.unit ?? null,
          ing.quantityText ?? null,
          ing.notes ?? null,
          ing.isOptional ? 1 : 0,
          idx,
        ),
    );
  });

  data.steps.forEach((step, idx) => {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO recipe_steps (id, recipe_id, step_number, instruction, duration_seconds)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(
          crypto.randomUUID(),
          recipeId,
          idx + 1,
          step.instruction,
          step.durationSeconds ?? null,
        ),
    );
  });

  for (const catId of uniqueCategoryIds) {
    batchStmts.push(
      d1
        .prepare("INSERT INTO recipe_categories (recipe_id, category_id) VALUES (?, ?)")
        .bind(recipeId, catId),
    );
  }

  await d1.batch(batchStmts);

  return {
    ok: true,
    data: { id: recipeId, slug, version: 1, status: "draft" },
  };
}

export async function updateRecipe(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
  expectedVersion: number,
  rawInput: RecipeDraftInput,
): Promise<RecipeMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, code: "FORBIDDEN", message: "Suspended accounts cannot edit recipes." };
  }

  const db = createDb(d1);
  const existingRows = await db
    .select()
    .from(schema.recipes)
    .where(eq(schema.recipes.id, recipeId))
    .limit(1);

  const existing = existingRows[0];
  if (!existing || existing.status === "deleted") {
    return { ok: false, code: "NOT_FOUND", message: "Recipe not found." };
  }
  if (existing.authorId !== actor.userId) {
    return { ok: false, code: "FORBIDDEN", message: "You can only edit your own recipes." };
  }
  if (existing.status === "hidden") {
    return {
      ok: false,
      code: "HIDDEN_BY_MODERATION",
      message: "This recipe was hidden by a moderator and cannot be edited until reviewed.",
    };
  }
  if (existing.version !== expectedVersion) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe was modified in another session. Reload to review the latest version.",
    };
  }

  // Published recipes must remain valid against publication rules when edited
  const validationSchema =
    existing.status === "published" ? recipePublishValidationSchema : recipeDraftSchema;
  const parsed = validationSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Please fix the highlighted recipe fields.",
      fieldErrors: extractZodErrors(parsed.error.issues),
    };
  }

  const data = parsed.data;
  const existingCatRows = await db
    .select({ categoryId: schema.recipeCategories.categoryId })
    .from(schema.recipeCategories)
    .where(eq(schema.recipeCategories.recipeId, recipeId));
  const existingCatSet = new Set(existingCatRows.map((r) => r.categoryId));

  const uniqueCategoryIds = Array.from(new Set(data.categoryIds));
  const categoriesOk = await validateActiveCategories(db, uniqueCategoryIds, existingCatSet);
  if (!categoriesOk) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "One or more newly selected categories are unavailable or archived.",
      fieldErrors: { categoryIds: "Please choose only active categories." },
    };
  }

  const ingredientIdMap = await resolveCanonicalIngredientIds(d1, db, data.ingredients);
  const nextVersion = expectedVersion + 1;
  const now = Math.floor(Date.now() / 1000);

  // Every child mutation is guarded by `version = nextVersion` so a concurrent stale
  // version update leaves ALL child rows untouched inside the same atomic D1 batch (REC-06).
  const guardSql =
    "EXISTS (SELECT 1 FROM recipes WHERE id = ? AND author_id = ? AND version = ? AND status IN ('draft', 'published'))";

  const batchStmts: D1PreparedStatement[] = [
    d1
      .prepare(
        `UPDATE recipes SET
          title = ?, description = ?, prep_time = ?, cook_time = ?, servings = ?,
          difficulty = ?, language = ?, origin = ?, tips = ?, allergen_notes = ?,
          source_credit = ?, source_url = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND author_id = ? AND version = ? AND status IN ('draft', 'published')`,
      )
      .bind(
        data.title,
        data.description ?? null,
        data.prepTime ?? null,
        data.cookTime ?? null,
        data.servings ?? null,
        data.difficulty ?? null,
        data.language,
        data.origin ?? null,
        data.tips ?? null,
        data.allergenNotes ?? null,
        data.sourceCredit ?? null,
        data.sourceUrl ?? null,
        now,
        recipeId,
        actor.userId,
        expectedVersion,
      ),
    d1
      .prepare(`DELETE FROM recipe_ingredients WHERE recipe_id = ? AND ${guardSql}`)
      .bind(recipeId, recipeId, actor.userId, nextVersion),
    d1
      .prepare(`DELETE FROM recipe_steps WHERE recipe_id = ? AND ${guardSql}`)
      .bind(recipeId, recipeId, actor.userId, nextVersion),
    d1
      .prepare(`DELETE FROM recipe_categories WHERE recipe_id = ? AND ${guardSql}`)
      .bind(recipeId, recipeId, actor.userId, nextVersion),
  ];

  data.ingredients.forEach((ing, idx) => {
    const ingId = ingredientIdMap.get(normalizeIngredientName(ing.name));
    if (!ingId) return;
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO recipe_ingredients (
            id, recipe_id, ingredient_id, quantity, unit, quantity_text, notes, is_optional, sort_order
          )
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?
          WHERE ${guardSql}`,
        )
        .bind(
          crypto.randomUUID(),
          recipeId,
          ingId,
          ing.quantity ?? null,
          ing.unit ?? null,
          ing.quantityText ?? null,
          ing.notes ?? null,
          ing.isOptional ? 1 : 0,
          idx,
          recipeId,
          actor.userId,
          nextVersion,
        ),
    );
  });

  data.steps.forEach((step, idx) => {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO recipe_steps (id, recipe_id, step_number, instruction, duration_seconds)
           SELECT ?, ?, ?, ?, ?
           WHERE ${guardSql}`,
        )
        .bind(
          crypto.randomUUID(),
          recipeId,
          idx + 1,
          step.instruction,
          step.durationSeconds ?? null,
          recipeId,
          actor.userId,
          nextVersion,
        ),
    );
  });

  for (const catId of uniqueCategoryIds) {
    batchStmts.push(
      d1
        .prepare(
          `INSERT INTO recipe_categories (recipe_id, category_id)
           SELECT ?, ?
           WHERE ${guardSql}`,
        )
        .bind(recipeId, catId, recipeId, actor.userId, nextVersion),
    );
  }

  if (existing.status === "published") {
    const ingredientNamesText = data.ingredients.map((i) => i.name.trim()).join(" ");
    batchStmts.push(
      d1
        .prepare(
          `DELETE FROM recipes_fts WHERE recipe_id = ? AND EXISTS (SELECT 1 FROM recipes WHERE id = ? AND version = ? AND status = 'published')`,
        )
        .bind(recipeId, recipeId, nextVersion),
      d1
        .prepare(
          `INSERT INTO recipes_fts (recipe_id, title, description, ingredient_names)
           SELECT ?, ?, ?, ?
           WHERE EXISTS (SELECT 1 FROM recipes WHERE id = ? AND version = ? AND status = 'published')`,
        )
        .bind(
          recipeId,
          data.title,
          data.description ?? "",
          ingredientNamesText,
          recipeId,
          nextVersion,
        ),
    );
  }

  const results = await d1.batch(batchStmts);
  const updatedRows = results[0]?.meta?.changes ?? 0;
  if (updatedRows !== 1) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe was modified in another session. Reload to review the latest version.",
    };
  }

  return {
    ok: true,
    data: { id: recipeId, slug: existing.slug, version: nextVersion, status: existing.status },
  };
}

export async function publishRecipe(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, code: "FORBIDDEN", message: "Suspended accounts cannot publish recipes." };
  }

  const db = createDb(d1);
  const owned = await getOwnedRecipeForEdit(db, actor, recipeId);
  if (!owned) {
    return { ok: false, code: "NOT_FOUND", message: "Recipe not found." };
  }
  if (owned.status === "hidden") {
    return {
      ok: false,
      code: "HIDDEN_BY_MODERATION",
      message: "Moderator-hidden recipes cannot be republished by the author.",
    };
  }
  if (owned.version !== expectedVersion) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe was modified elsewhere. Reload before publishing.",
    };
  }

  const parsed = recipePublishValidationSchema.safeParse({
    title: owned.title,
    description: owned.description,
    prepTime: owned.prepTime,
    cookTime: owned.cookTime,
    servings: owned.servings,
    difficulty: owned.difficulty,
    language: owned.language,
    origin: owned.origin,
    tips: owned.tips,
    allergenNotes: owned.allergenNotes,
    sourceCredit: owned.sourceCredit,
    sourceUrl: owned.sourceUrl,
    categoryIds: owned.categoryIds,
    ingredients: owned.ingredients,
    steps: owned.steps,
  });

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Complete all required fields before publishing.",
      fieldErrors: extractZodErrors(parsed.error.issues),
    };
  }

  const coverCount = owned.images.filter((img) => img.imageType === "cover").length;
  if (coverCount !== 1) {
    return {
      ok: false,
      code: "MISSING_COVER_IMAGE",
      message: "Add one cover photo before publishing your recipe.",
      fieldErrors: { coverImage: "A cover photo is required to publish." },
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const nextVersion = expectedVersion + 1;
  const ftsStmts = buildFtsUpsertStatements(d1, {
    recipeId: owned.id,
    title: parsed.data.title,
    description: parsed.data.description ?? "",
    ingredientNames: parsed.data.ingredients.map((i) => i.name),
  });

  const results = await d1.batch([
    d1
      .prepare(
        `UPDATE recipes SET
          status = 'published',
          published_at = COALESCE(published_at, ?),
          updated_at = ?,
          version = version + 1
         WHERE id = ? AND author_id = ? AND version = ? AND status IN ('draft', 'published')`,
      )
      .bind(now, now, owned.id, actor.userId, expectedVersion),
    ...ftsStmts,
  ]);

  if ((results[0]?.meta?.changes ?? 0) !== 1) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe was modified elsewhere. Reload before publishing.",
    };
  }

  return {
    ok: true,
    data: { id: owned.id, slug: owned.slug, version: nextVersion, status: "published" },
  };
}

export async function unpublishRecipe(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  if (actor.status !== "active") {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: "Suspended accounts cannot unpublish recipes.",
    };
  }

  const db = createDb(d1);
  const rows = await db
    .select()
    .from(schema.recipes)
    .where(eq(schema.recipes.id, recipeId))
    .limit(1);

  const existing = rows[0];
  if (!existing || existing.status === "deleted") {
    return { ok: false, code: "NOT_FOUND", message: "Recipe not found." };
  }
  if (existing.authorId !== actor.userId) {
    return { ok: false, code: "FORBIDDEN", message: "You can only manage your own recipes." };
  }
  if (existing.status === "hidden") {
    return {
      ok: false,
      code: "HIDDEN_BY_MODERATION",
      message: "Moderator-hidden recipes cannot be changed by the author.",
    };
  }

  const now = Math.floor(Date.now() / 1000);
  const results = await d1.batch([
    d1
      .prepare(
        `UPDATE recipes SET status = 'draft', updated_at = ?, version = version + 1
         WHERE id = ? AND author_id = ? AND version = ? AND status = 'published'`,
      )
      .bind(now, recipeId, actor.userId, expectedVersion),
    buildFtsDeleteStatement(d1, recipeId),
  ]);

  if ((results[0]?.meta?.changes ?? 0) !== 1) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe was modified elsewhere or is no longer published.",
    };
  }

  return {
    ok: true,
    data: { id: recipeId, slug: existing.slug, version: expectedVersion + 1, status: "draft" },
  };
}

export async function softDeleteRecipe(
  d1: D1Database,
  actor: ViewerProfile,
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  if (actor.status !== "active") {
    return { ok: false, code: "FORBIDDEN", message: "Suspended accounts cannot delete recipes." };
  }

  const db = createDb(d1);
  const rows = await db
    .select()
    .from(schema.recipes)
    .where(eq(schema.recipes.id, recipeId))
    .limit(1);

  const existing = rows[0];
  if (!existing || existing.status === "deleted") {
    return { ok: false, code: "NOT_FOUND", message: "Recipe not found." };
  }
  if (existing.authorId !== actor.userId) {
    return { ok: false, code: "FORBIDDEN", message: "You can only delete your own recipes." };
  }

  const now = Math.floor(Date.now() / 1000);
  const results = await d1.batch([
    d1
      .prepare(
        `UPDATE recipes SET status = 'deleted', deleted_at = ?, updated_at = ?, version = version + 1
         WHERE id = ? AND author_id = ? AND version = ? AND status IN ('draft', 'published')`,
      )
      .bind(now, now, recipeId, actor.userId, expectedVersion),
    buildFtsDeleteStatement(d1, recipeId),
  ]);

  if ((results[0]?.meta?.changes ?? 0) !== 1) {
    return {
      ok: false,
      code: "VERSION_CONFLICT",
      message: "This recipe could not be deleted because its state changed. Reload and try again.",
    };
  }

  return {
    ok: true,
    data: { id: recipeId, slug: existing.slug, version: expectedVersion + 1, status: "deleted" },
  };
}
