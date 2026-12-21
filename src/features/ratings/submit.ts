import type { RatingActionResult, RatingScore, SubmitRating } from "./types";

export const RATING_NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

/**
 * Calls the rating action and always settles to a result.
 *
 * A server action rejects instead of returning `{ ok: false }` when the request itself fails
 * (offline, timeout, server error), so the caller would never reach its rollback. This turns
 * any rejection into a failed result.
 */
export async function settleRatingSubmission(
  submitRating: SubmitRating,
  recipeId: string,
  score: RatingScore,
  recipeSlug: string,
): Promise<RatingActionResult> {
  try {
    const result = await submitRating(recipeId, score, recipeSlug);
    if (!result || typeof result !== "object" || typeof result.ok !== "boolean") {
      return { ok: false, message: RATING_NETWORK_ERROR_MESSAGE };
    }
    return result;
  } catch {
    return { ok: false, message: RATING_NETWORK_ERROR_MESSAGE };
  }
}
