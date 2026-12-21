import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles } from "./profiles";
import { recipes } from "./recipes";

export const recipeRatings = sqliteTable(
  "recipe_ratings",
  {
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.recipeId] }),
    check(
      "recipe_ratings_score_check",
      sql`typeof(${table.score}) = 'integer' AND ${table.score} BETWEEN 1 AND 5`,
    ),
    index("recipe_ratings_recipe_idx").on(table.recipeId),
  ],
);
