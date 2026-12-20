import { z } from "zod";

export const ratingSchema = z.object({
  recipeId: z.string().trim().min(1, "Recipe ID is required."),
  score: z
    .number()
    .int("Rating must be a whole number.")
    .min(1, "Minimum rating is 1 star.")
    .max(5, "Maximum rating is 5 stars."),
});

export type RatingInput = z.infer<typeof ratingSchema>;