import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  unique,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { profiles } from "./profiles";

export const RECIPE_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type RecipeDifficulty = (typeof RECIPE_DIFFICULTIES)[number];

export const RECIPE_STATUSES = ["draft", "published", "hidden", "deleted"] as const;
export type RecipeStatus = (typeof RECIPE_STATUSES)[number];

export const CATEGORY_TYPES = ["meal", "cuisine", "diet", "occasion", "tag"] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export const RECIPE_IMAGE_TYPES = ["cover", "gallery", "step"] as const;
export type RecipeImageType = (typeof RECIPE_IMAGE_TYPES)[number];

export const recipes = sqliteTable(
  "recipes",
  {
    id: text("id").primaryKey(),
    authorId: text("author_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    prepTime: integer("prep_time"),
    cookTime: integer("cook_time"),
    servings: integer("servings"),
    difficulty: text("difficulty").$type<RecipeDifficulty>(),
    language: text("language").notNull().default("en"),
    origin: text("origin"),
    estimatedCostMinor: integer("estimated_cost_minor"),
    currency: text("currency"),
    tips: text("tips"),
    allergenNotes: text("allergen_notes"),
    sourceCredit: text("source_credit"),
    sourceUrl: text("source_url"),
    status: text("status").$type<RecipeStatus>().notNull().default("draft"),
    publishedAt: integer("published_at"),
    deletedAt: integer("deleted_at"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at")
      .notNull()
      .default(sql`(unixepoch())`),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    check("recipes_prep_time_check", sql`${table.prepTime} IS NULL OR ${table.prepTime} >= 0`),
    check("recipes_cook_time_check", sql`${table.cookTime} IS NULL OR ${table.cookTime} >= 0`),
    check("recipes_servings_check", sql`${table.servings} IS NULL OR ${table.servings} > 0`),
    check(
      "recipes_difficulty_check",
      sql`${table.difficulty} IS NULL OR ${table.difficulty} IN ('easy', 'medium', 'hard')`,
    ),
    check(
      "recipes_estimated_cost_check",
      sql`${table.estimatedCostMinor} IS NULL OR ${table.estimatedCostMinor} >= 0`,
    ),
    check(
      "recipes_status_check",
      sql`${table.status} IN ('draft', 'published', 'hidden', 'deleted')`,
    ),
    check("recipes_version_check", sql`${table.version} >= 1`),
    index("recipes_status_published_id_idx").on(table.status, table.publishedAt, table.id),
    index("recipes_author_status_updated_idx").on(table.authorId, table.status, table.updatedAt),
    index("recipes_status_difficulty_idx").on(table.status, table.difficulty),
  ],
);

export const ingredients = sqliteTable("ingredients", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull().unique(),
  createdAt: integer("created_at")
    .notNull()
    .default(sql`(unixepoch())`),
  updatedAt: integer("updated_at")
    .notNull()
    .default(sql`(unixepoch())`),
});

export const recipeIngredients = sqliteTable(
  "recipe_ingredients",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    ingredientId: text("ingredient_id")
      .notNull()
      .references(() => ingredients.id, { onDelete: "restrict" }),
    quantity: real("quantity"),
    unit: text("unit"),
    quantityText: text("quantity_text"),
    notes: text("notes"),
    isOptional: integer("is_optional").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    check(
      "recipe_ingredients_quantity_check",
      sql`${table.quantity} IS NULL OR ${table.quantity} > 0`,
    ),
    check("recipe_ingredients_is_optional_check", sql`${table.isOptional} IN (0, 1)`),
    check("recipe_ingredients_sort_order_check", sql`${table.sortOrder} >= 0`),
    index("recipe_ingredients_recipe_sort_idx").on(table.recipeId, table.sortOrder),
    index("recipe_ingredients_ingredient_recipe_idx").on(table.ingredientId, table.recipeId),
  ],
);

export const recipeSteps = sqliteTable(
  "recipe_steps",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    stepNumber: integer("step_number").notNull(),
    instruction: text("instruction").notNull(),
    durationSeconds: integer("duration_seconds"),
  },
  (table) => [
    check("recipe_steps_step_number_check", sql`${table.stepNumber} >= 1`),
    check(
      "recipe_steps_duration_check",
      sql`${table.durationSeconds} IS NULL OR ${table.durationSeconds} > 0`,
    ),
    uniqueIndex("recipe_steps_recipe_step_unique").on(table.recipeId, table.stepNumber),
    unique("recipe_steps_id_recipe_unique").on(table.id, table.recipeId),
  ],
);

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    type: text("type").$type<CategoryType>().notNull(),
    description: text("description"),
    isActive: integer("is_active").notNull().default(1),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    check(
      "categories_type_check",
      sql`${table.type} IN ('meal', 'cuisine', 'diet', 'occasion', 'tag')`,
    ),
    check("categories_is_active_check", sql`${table.isActive} IN (0, 1)`),
  ],
);

export const recipeCategories = sqliteTable(
  "recipe_categories",
  {
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.recipeId, table.categoryId] }),
    index("recipe_categories_category_recipe_idx").on(table.categoryId, table.recipeId),
  ],
);

export const recipeImages = sqliteTable(
  "recipe_images",
  {
    id: text("id").primaryKey(),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    stepId: text("step_id"),
    objectKey: text("object_key").notNull().unique(),
    imageType: text("image_type").$type<RecipeImageType>().notNull(),
    altText: text("alt_text").notNull().default(""),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    foreignKey({
      columns: [table.stepId, table.recipeId],
      foreignColumns: [recipeSteps.id, recipeSteps.recipeId],
      name: "recipe_images_step_same_recipe_fk",
    }).onDelete("restrict"),
    check("recipe_images_type_check", sql`${table.imageType} IN ('cover', 'gallery', 'step')`),
    check("recipe_images_size_check", sql`${table.sizeBytes} > 0`),
    check("recipe_images_width_check", sql`${table.width} > 0`),
    check("recipe_images_height_check", sql`${table.height} > 0`),
    check("recipe_images_sort_order_check", sql`${table.sortOrder} >= 0`),
    index("recipe_images_recipe_sort_idx").on(table.recipeId, table.sortOrder),
    uniqueIndex("recipe_images_single_cover_idx")
      .on(table.recipeId)
      .where(sql`${table.imageType} = 'cover'`),
  ],
);
