import { describe, expect, it } from "vitest";
import {
  describeRatingSummary,
  filledStars,
  formatRatingAverage,
  formatRatingCount,
} from "@/features/ratings/format";
import { isRatingScore } from "@/features/ratings/types";

describe("Rating display formatting (CR-OR-001, Activity 3)", () => {
  it("shows the average to one decimal place", () => {
    expect(formatRatingAverage(4)).toBe("4.0");
    expect(formatRatingAverage(2)).toBe("2.0");
    expect(formatRatingAverage(3.666)).toBe("3.7");
    expect(formatRatingAverage(null)).toBeNull();
    expect(formatRatingAverage(0)).toBeNull();
  });

  it("uses singular and plural vote counts", () => {
    expect(formatRatingCount(1)).toBe("1 rating");
    expect(formatRatingCount(2)).toBe("2 ratings");
    expect(formatRatingCount(0)).toBeNull();
  });

  it("describes the regression scenario from Task 3 section 6.2", () => {
    // Two members rate 5 and 3, then the first member changes 5 to 1.
    expect(describeRatingSummary({ average: 4, count: 2 })).toBe(
      "Rated 4.0 out of 5 from 2 ratings",
    );
    expect(describeRatingSummary({ average: 2, count: 2 })).toBe(
      "Rated 2.0 out of 5 from 2 ratings",
    );
  });

  it("shows the empty state when a recipe has no votes", () => {
    expect(describeRatingSummary({ average: null, count: 0 })).toBe("No ratings yet");
  });

  it("fills stars to the nearest half", () => {
    expect(filledStars(4)).toBe(4);
    expect(filledStars(3.7)).toBe(3.5);
    expect(filledStars(3.8)).toBe(4);
    expect(filledStars(null)).toBe(0);
  });

  it("accepts only whole scores from 1 to 5", () => {
    expect(isRatingScore(1)).toBe(true);
    expect(isRatingScore(5)).toBe(true);
    expect(isRatingScore(0)).toBe(false);
    expect(isRatingScore(6)).toBe(false);
    expect(isRatingScore(2.5)).toBe(false);
    expect(isRatingScore("3")).toBe(false);
  });
});
