"use server";

import { revalidatePath } from "next/cache";
import { getD1Database } from "@/lib/cloudflare";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import {
  removeRecipeFromCookbook,
  saveRecipeToCookbook,
  type CookbookMutationResult,
} from "./service";

export async function toggleBookmarkAction(
  recipeId: string,
  shouldSave: boolean,
  recipeSlug?: string,
): Promise<CookbookMutationResult> {
  try {
    const actor = await requireActiveMember();
    const d1 = getD1Database();

    const result = shouldSave
      ? await saveRecipeToCookbook(d1, actor, recipeId)
      : await removeRecipeFromCookbook(d1, actor, recipeId);

    if (result.ok) {
      revalidatePath("/cookbook");
      if (recipeSlug) {
        revalidatePath(`/recipes/${recipeSlug}`);
      }
    }

    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, message: error.message };
    }
    return { ok: false, message: "Could not update your cookbook right now." };
  }
}
