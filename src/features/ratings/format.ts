import type { RatingSummary } from "./types";

/** "4.0" for an average of 4; null when there is nothing to show. */
export function formatRatingAverage(average: number | null | undefined): string | null {
  if (average == null || !Number.isFinite(average) || average <= 0) {
    return null;
  }
  const clamped = Math.min(Math.max(average, 1), 5);
  return clamped.toFixed(1);
}

/** "1 rating", "2 ratings"; null for an empty or invalid count. */
export function formatRatingCount(count: number | null | undefined): string | null {
  if (count == null || !Number.isFinite(count) || count <= 0) {
    return null;
  }
  const whole = Math.trunc(count);
  return whole === 1 ? "1 rating" : `${whole} ratings`;
}

/** Sentence for screen readers and for the empty state. */
export function describeRatingSummary(summary: RatingSummary): string {
  const average = formatRatingAverage(summary.average);
  const count = formatRatingCount(summary.count);
  if (!average || !count) {
    return "No ratings yet";
  }
  return `Rated ${average} out of 5 from ${count}`;
}

/** Number of stars to fill for an average, to the nearest half star. */
export function filledStars(average: number | null | undefined): number {
  const formatted = formatRatingAverage(average);
  if (!formatted) return 0;
  return Math.round(Number(formatted) * 2) / 2;
}
