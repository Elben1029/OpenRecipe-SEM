export const RATING_SCORES = [1, 2, 3, 4, 5] as const;

export type RatingScore = (typeof RATING_SCORES)[number];

/** Public summary shown to every reader of a published recipe. */
export interface RatingSummary {
  /** Mean score from 1 to 5, or null when the recipe has no votes. */
  average: number | null;
  count: number;
}

/** Who is looking at the recipe page, as far as rating is concerned. */
export type RatingViewerState = "guest" | "active" | "restricted";

export type RatingActionResult =
  { ok: true; score: RatingScore; summary: RatingSummary } | { ok: false; message: string };

export type SubmitRating = (
  recipeId: string,
  score: RatingScore,
  recipeSlug: string,
) => Promise<RatingActionResult>;

export function isRatingScore(value: unknown): value is RatingScore {
  return typeof value === "number" && (RATING_SCORES as readonly number[]).includes(value);
}

/**
 * Checks that a value has the shape of a rating summary: a whole, non-negative count, and an
 * average from 1 to 5 when there are votes or null when there are none.
 */
export function isRatingSummary(value: unknown): value is RatingSummary {
  if (!value || typeof value !== "object") return false;
  const { average, count } = value as Record<string, unknown>;
  if (typeof count !== "number" || !Number.isInteger(count) || count < 0) return false;
  if (count === 0) return average === null;
  return typeof average === "number" && Number.isFinite(average) && average >= 1 && average <= 5;
}
