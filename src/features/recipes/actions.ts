"use server";

import { revalidatePath } from "next/cache";
import { getD1Database } from "@/lib/cloudflare";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import {
  createRecipeDraft,
  publishRecipe,
  softDeleteRecipe,
  unpublishRecipe,
  updateRecipe,
  type RecipeMutationResult,
} from "./service";
import type { RecipeDraftInput } from "./validation";

export async function saveRecipeAction(params: {
  recipeId?: string;
  expectedVersion?: number;
  input: RecipeDraftInput;
}): Promise<RecipeMutationResult> {
  try {
    const actor = await requireActiveMember();
    const d1 = getD1Database();

    const result =
      params.recipeId && params.expectedVersion != null
        ? await updateRecipe(d1, actor, params.recipeId, params.expectedVersion, params.input)
        : await createRecipeDraft(d1, actor, params.input);

    if (result.ok) {
      revalidatePath("/my-recipes");
      revalidatePath(`/my-recipes/${result.data.id}/edit`);
      revalidatePath(`/recipes/${result.data.slug}`);
      revalidatePath(`/users/${actor.username}`);
    }
    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, code: "FORBIDDEN", message: error.message };
    }
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Could not save recipe right now. Please try again.",
    };
  }
}

export async function publishRecipeAction(
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  try {
    const actor = await requireActiveMember();
    const result = await publishRecipe(getD1Database(), actor, recipeId, expectedVersion);
    if (result.ok) {
      revalidatePath("/");
      revalidatePath("/explore");
      revalidatePath("/my-recipes");
      revalidatePath(`/my-recipes/${result.data.id}/edit`);
      revalidatePath(`/recipes/${result.data.slug}`);
      revalidatePath(`/users/${actor.username}`);
    }
    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, code: "FORBIDDEN", message: error.message };
    }
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Could not publish recipe right now. Please try again.",
    };
  }
}

export async function unpublishRecipeAction(
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  try {
    const actor = await requireActiveMember();
    const result = await unpublishRecipe(getD1Database(), actor, recipeId, expectedVersion);
    if (result.ok) {
      revalidatePath("/");
      revalidatePath("/explore");
      revalidatePath("/my-recipes");
      revalidatePath(`/my-recipes/${result.data.id}/edit`);
      revalidatePath(`/recipes/${result.data.slug}`);
      revalidatePath(`/users/${actor.username}`);
    }
    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, code: "FORBIDDEN", message: error.message };
    }
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Could not unpublish recipe right now.",
    };
  }
}

export async function deleteRecipeAction(
  recipeId: string,
  expectedVersion: number,
): Promise<RecipeMutationResult> {
  try {
    const actor = await requireActiveMember();
    const result = await softDeleteRecipe(getD1Database(), actor, recipeId, expectedVersion);
    if (result.ok) {
      revalidatePath("/");
      revalidatePath("/explore");
      revalidatePath("/my-recipes");
      revalidatePath(`/recipes/${result.data.slug}`);
      revalidatePath(`/users/${actor.username}`);
    }
    return result;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, code: "FORBIDDEN", message: error.message };
    }
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Could not delete recipe right now.",
    };
  }
}
