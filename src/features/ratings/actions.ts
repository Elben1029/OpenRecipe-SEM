"use server";

import { revalidatePath } from "next/cache";
import { getD1Database } from "@/lib/cloudflare";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import { getRateableRecipe, getRatingSummary, saveRating } from "./service";
import { ratingSchema } from "./validation";

export async function submitRatingAction(
  recipeId: string,
  score: 1 | 2 | 3 | 4 | 5,
  recipeSlug: string,
) {
  try {
    const actor = await requireActiveMember();
    const input = ratingSchema.safeParse({ recipeId, score });

    if (!input.success) {
      return {
        ok: false,
        message: "Select a valid recipe and 1–5 stars.",
      } as const;
    }

    const d1 = getD1Database();
    const recipe = await getRateableRecipe(d1, input.data.recipeId);

    if (!recipe || recipe.slug !== recipeSlug) {
      return {
        ok: false,
        message: "Recipe unavailable. Refresh the page.",
      } as const;
    }

    await saveRating(d1, actor.userId, recipe.id, score);

    const summary = await getRatingSummary(d1, recipe.id);

    revalidatePath(`/recipes/${recipe.slug}`);

    return { ok: true, score, summary } as const;
  } catch (error) {
    const message =
      error instanceof AuthError
        ? error.message
        : "Could not confirm your rating. Refresh the page and check.";

    return { ok: false, message } as const;
  }
}