import { z } from "zod";

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "api",
  "auth",
  "about",
  "categories",
  "cookbook",
  "create",
  "create-recipe",
  "explore",
  "guidelines",
  "help",
  "login",
  "logout",
  "moderator",
  "my-recipes",
  "openrecipe",
  "privacy",
  "profile",
  "recipes",
  "root",
  "settings",
  "support",
  "system",
  "terms",
  "user",
  "users",
]);

export const USERNAME_REGEX = /^[a-z0-9](?:[a-z0-9_]{1,22}[a-z0-9])?$/;

export function normalizeUsername(raw: string): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);

  if (cleaned.length >= 3) {
    return cleaned;
  }
  return `cook_${cleaned || "member"}`.slice(0, 24);
}

export const profileUpdateSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(60, "Display name must be 60 characters or fewer."),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters.")
    .max(24, "Username must be 24 characters or fewer.")
    .regex(
      USERNAME_REGEX,
      "Username may contain only lowercase letters, numbers, and underscores, and must start and end with a letter or number.",
    )
    .refine((val) => !RESERVED_USERNAMES.has(val), "This username is reserved."),
  bio: z
    .string()
    .trim()
    .max(280, "Bio must be 280 characters or fewer.")
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>;
export type ParsedProfileUpdate = z.output<typeof profileUpdateSchema>;
