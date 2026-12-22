import { describe, expect, it } from "vitest";
import {
  RATING_INVALID_RESPONSE_MESSAGE,
  RATING_NETWORK_ERROR_MESSAGE,
  settleRatingSubmission,
} from "@/features/ratings/submit";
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

  it.each([
    ["the score is missing", { ok: true, summary: { average: 4, count: 2 } }],
    ["the summary is missing", { ok: true, score: 4 }],
    [
      "the score differs from the one sent",
      { ok: true, score: 2, summary: { average: 4, count: 2 } },
    ],
    ["the average is out of range", { ok: true, score: 4, summary: { average: 7, count: 2 } }],
    [
      "the count is not a whole number",
      { ok: true, score: 4, summary: { average: 4, count: 1.5 } },
    ],
    [
      "votes exist but the average is null",
      { ok: true, score: 4, summary: { average: null, count: 3 } },
    ],
  ])("rejects a success reply when %s", async (_case, reply) => {
    const submit = (async () => reply) as unknown as SubmitRating;
    await expect(settleRatingSubmission(submit, "recipe-1", 4, "nasi-lemak")).resolves.toEqual({
      ok: false,
      message: RATING_INVALID_RESPONSE_MESSAGE,
    });
  });

  it("rejects a failure reply that has no message", async () => {
    const submit = (async () => ({ ok: false })) as unknown as SubmitRating;
    await expect(settleRatingSubmission(submit, "recipe-1", 4, "nasi-lemak")).resolves.toEqual({
      ok: false,
      message: RATING_INVALID_RESPONSE_MESSAGE,
    });
  });
});
