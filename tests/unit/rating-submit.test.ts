import { describe, expect, it } from "vitest";
import { RATING_NETWORK_ERROR_MESSAGE, settleRatingSubmission } from "@/features/ratings/submit";
import type { SubmitRating } from "@/features/ratings/types";

describe("Rating submission settling (CR-OR-001, Activity 3)", () => {
  it("passes a successful result through unchanged", async () => {
    const submit: SubmitRating = async (_recipeId, score) => ({
      ok: true,
      score,
      summary: { average: 4, count: 2 },
    });
    await expect(settleRatingSubmission(submit, "recipe-1", 5, "nasi-lemak")).resolves.toEqual({
      ok: true,
      score: 5,
      summary: { average: 4, count: 2 },
    });
  });

  it("passes a failed result from the server through unchanged", async () => {
    const submit: SubmitRating = async () => ({ ok: false, message: "Recipe unavailable." });
    await expect(settleRatingSubmission(submit, "recipe-1", 3, "nasi-lemak")).resolves.toEqual({
      ok: false,
      message: "Recipe unavailable.",
    });
  });

  it("turns a network failure into a failed result so the old score can be restored", async () => {
    const submit: SubmitRating = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(settleRatingSubmission(submit, "recipe-1", 4, "nasi-lemak")).resolves.toEqual({
      ok: false,
      message: RATING_NETWORK_ERROR_MESSAGE,
    });
  });

  it("treats an unreadable reply as a failure", async () => {
    const submit = (async () => undefined) as unknown as SubmitRating;
    await expect(settleRatingSubmission(submit, "recipe-1", 2, "nasi-lemak")).resolves.toEqual({
      ok: false,
      message: RATING_NETWORK_ERROR_MESSAGE,
    });
  });
});
