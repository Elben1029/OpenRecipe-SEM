import { describe, expect, it } from "vitest";
import { ratingSchema } from "@/features/ratings/validation";

describe("Recipe rating validation", () => {
  it.each([1, 2, 3, 4, 5])("accepts a score of %i", (score) => {
    const result = ratingSchema.safeParse({
      recipeId: "recipe-001",
      score,
    });

    expect(result.success).toBe(true);
  });

  it.each([0, 6, 3.5, -1])("rejects a score of %s", (score) => {
    const result = ratingSchema.safeParse({
      recipeId: "recipe-001",
      score,
    });

    expect(result.success).toBe(false);
  });

  it("rejects an empty recipe ID", () => {
    const result = ratingSchema.safeParse({
      recipeId: "",
      score: 4,
    });

    expect(result.success).toBe(false);
  });
});