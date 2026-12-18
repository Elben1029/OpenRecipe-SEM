import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles } from "./profiles";
import { recipes } from "./recipes";

export const savedRecipes = sqliteTable(
  "saved_recipes",
  {
    userId: text("user_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "cascade" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.recipeId] }),
    index("saved_recipes_user_created_idx").on(table.userId, table.createdAt),
    index("saved_recipes_recipe_idx").on(table.recipeId),
  ],
);
