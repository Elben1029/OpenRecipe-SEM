import { z } from "zod";
import { RECIPE_DIFFICULTIES } from "@/db/schema";

export function normalizeIngredientName(raw: string): string {
  return raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugifyRecipeTitle(raw: string): string {
  const base = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);

  return base || "recipe";
}

export function parseIngredientLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:[-*•–—]\s+|\d+[.)]\s+)/, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

export function parseStepLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^(?:step\s+\d+\s*[:.)-]?\s+|\d+[.)]\s+|[-*•–—]\s+)/i, "")
        .trim(),
    )
    .filter((line) => line.length > 0);
}

export const recipeIngredientInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Ingredient name is required.")
    .max(200, "Each ingredient line must be 200 characters or fewer."),
  quantity: z
    .number()
    .positive("Quantity must be greater than zero.")
    .max(100000)
    .nullable()
    .optional(),
  unit: z
    .string()
    .trim()
    .max(24, "Unit must be 24 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  quantityText: z
    .string()
    .trim()
    .max(40, "Amount text must be 40 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  notes: z
    .string()
    .trim()
    .max(120, "Notes must be 120 characters or fewer.")
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  isOptional: z.boolean().default(false),
});

export const recipeStepInputSchema = z.object({
  instruction: z
    .string()
    .trim()
    .min(1, "Step instruction is required.")
    .max(2000, "Step instruction must be 2000 characters or fewer."),
  durationSeconds: z
    .number()
    .int()
    .positive("Timer duration must be greater than zero.")
    .max(86400)
    .nullable()
    .optional(),
});

const optionalTrimmedText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer.`)
    .nullable()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null));

const optionalSafeUrl = z
  .string()
  .trim()
  .max(500, "Source URL must be 500 characters or fewer.")
  .nullable()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Source URL must start with http:// or https://." },
  );

/**
 * Draft validation schema: permits incomplete recipes while protecting column integrity (REC-01).
 */
export const recipeDraftSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Recipe title is required.")
    .max(120, "Recipe title must be 120 characters or fewer."),
  description: optionalTrimmedText(1000),
  prepTime: z
    .number()
    .int()
    .min(0, "Prep time cannot be negative.")
    .max(1440)
    .nullable()
    .optional(),
  cookTime: z
    .number()
    .int()
    .min(0, "Cook time cannot be negative.")
    .max(2880)
    .nullable()
    .optional(),
  servings: z
    .number()
    .int()
    .min(1, "Servings must be at least 1.")
    .max(100, "Servings must be 100 or fewer.")
    .nullable()
    .optional(),
  difficulty: z.enum(RECIPE_DIFFICULTIES).nullable().optional(),
  language: z.string().trim().min(2).max(10).default("en"),
  origin: optionalTrimmedText(80),
  tips: optionalTrimmedText(1500),
  allergenNotes: optionalTrimmedText(500),
  sourceCredit: optionalTrimmedText(120),
  sourceUrl: optionalSafeUrl,
  categoryIds: z.array(z.string().min(1)).max(8, "Select at most 8 categories.").default([]),
  ingredients: z.array(recipeIngredientInputSchema).max(60).default([]),
  steps: z.array(recipeStepInputSchema).max(50).default([]),
});

export type RecipeDraftInput = z.input<typeof recipeDraftSchema>;
export type ParsedRecipeDraft = z.output<typeof recipeDraftSchema>;

/**
 * Strict publication validation rules (FR-03, Doc 01 §5, REC-03).
 */
export const recipePublishValidationSchema = recipeDraftSchema.extend({
  title: z
    .string()
    .trim()
    .min(3, "Recipe title must be at least 3 characters to publish.")
    .max(120, "Recipe title must be 120 characters or fewer."),
  prepTime: z.number().int().min(0, "Prep time is required and cannot be negative.").max(1440),
  cookTime: z.number().int().min(0, "Cook time is required and cannot be negative.").max(2880),
  servings: z.number().int().min(1, "Servings must be at least 1 to publish.").max(100),
  difficulty: z.enum(RECIPE_DIFFICULTIES, {
    message: "Select a difficulty level before publishing.",
  }),
  categoryIds: z
    .array(z.string().min(1))
    .min(1, "Select at least one category before publishing.")
    .max(8, "Select at most 8 categories."),
  ingredients: z
    .array(recipeIngredientInputSchema)
    .min(1, "Add at least one ingredient before publishing.")
    .refine(
      (items) => items.some((item) => !item.isOptional),
      "Include at least one required (non-optional) ingredient before publishing.",
    ),
  steps: z.array(recipeStepInputSchema).min(1, "Add at least one cooking step before publishing."),
});
