import { describe, expect, it } from "vitest";
import {
  normalizeIngredientName,
  parseIngredientLines,
  parseStepLines,
  recipeDraftSchema,
  recipePublishValidationSchema,
  slugifyRecipeTitle,
} from "@/features/recipes/validation";

describe("recipe validation and helpers", () => {
  it("normalizes canonical ingredient names consistently", () => {
    expect(normalizeIngredientName("  Fresh   Mackerel! ")).toBe("fresh mackerel");
    expect(normalizeIngredientName("Bird's Eye Chili")).toBe("bird's eye chili");
  });

  it("slugifies recipe titles cleanly", () => {
    expect(slugifyRecipeTitle("Grandma's Ayam Masak Kicap!")).toBe("grandma-s-ayam-masak-kicap");
    expect(slugifyRecipeTitle("   !!!   ")).toBe("recipe");
  });

  it("allows incomplete drafts with only a title (REC-01)", () => {
    const res = recipeDraftSchema.safeParse({ title: "Quick Draft" });
    expect(res.success).toBe(true);
  });

  it("enforces required fields and at least one non-optional ingredient at publication (REC-03)", () => {
    const missingReqIng = recipePublishValidationSchema.safeParse({
      title: "Optional Only Dish",
      prepTime: 10,
      cookTime: 15,
      servings: 2,
      difficulty: "easy",
      categoryIds: ["cat-1"],
      ingredients: [{ name: "Garnish", isOptional: true }],
      steps: [{ instruction: "Serve warm." }],
    });
    expect(missingReqIng.success).toBe(false);

    const valid = recipePublishValidationSchema.safeParse({
      title: "Valid Dish",
      prepTime: 10,
      cookTime: 15,
      servings: 2,
      difficulty: "easy",
      categoryIds: ["cat-1"],
      ingredients: [{ name: "Chicken", quantity: 300, unit: "g", isOptional: false }],
      steps: [{ instruction: "Cook chicken thoroughly." }],
    });
    expect(valid.success).toBe(true);
  });

  it("parses pasted multi-line ingredients and cooking steps cleanly", () => {
    const ingredients = parseIngredientLines(`
      - 600 g chicken, cut into bite-sized pieces
      • 3 tbsp dark soy sauce

      1. 4 cloves garlic, minced
      Salt to taste
    `);
    expect(ingredients).toEqual([
      "600 g chicken, cut into bite-sized pieces",
      "3 tbsp dark soy sauce",
      "4 cloves garlic, minced",
      "Salt to taste",
    ]);

    const steps = parseStepLines(`
      1. Heat oil in a wok until hot.

      Step 2: Stir-fry chicken for 5 minutes.
      - Simmer with soy sauce until tender.
    `);
    expect(steps).toEqual([
      "Heat oil in a wok until hot.",
      "Stir-fry chicken for 5 minutes.",
      "Simmer with soy sauce until tender.",
    ]);
  });
});
