import { isRatingScore, isRatingSummary } from "./types";
import type { RatingActionResult, RatingScore, SubmitRating } from "./types";

export const RATING_NETWORK_ERROR_MESSAGE =
  "Could not reach the server. Check your connection and try again.";

export const RATING_INVALID_RESPONSE_MESSAGE =
  "The server sent an unexpected reply. Your rating was not changed. Please try again.";

/**
 * Calls the rating action and always settles to a result.
 *
 * A server action rejects instead of returning `{ ok: false }` when the request itself fails
 * (offline, timeout, server error), so the caller would never reach its rollback. This turns
 * any rejection into a failed result.
 *
 * A reply that claims success is only trusted when it carries the score that was sent and a
 * valid summary. Otherwise the interface would read `summary.average` from undefined and crash,
 * so the reply is turned into a failed result and the previous rating is restored.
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
    if (result.ok) {
      if (
        !isRatingScore(result.score) ||
        result.score !== score ||
        !isRatingSummary(result.summary)
      ) {
        return { ok: false, message: RATING_INVALID_RESPONSE_MESSAGE };
      }
      return { ok: true, score: result.score, summary: result.summary };
    }
    if (typeof result.message !== "string" || result.message.trim() === "") {
      return { ok: false, message: RATING_INVALID_RESPONSE_MESSAGE };
    }
    return result;
  } catch {
    return { ok: false, message: RATING_NETWORK_ERROR_MESSAGE };
  }
}
