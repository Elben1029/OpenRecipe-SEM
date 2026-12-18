import { and, desc, eq, ne } from "drizzle-orm";
import { type AppDb, schema } from "@/db/client";
import type { ProfileRole, ProfileStatus } from "@/db/schema";
import {
  normalizeUsername,
  profileUpdateSchema,
  RESERVED_USERNAMES,
  type ProfileUpdateInput,
} from "./validation";

export interface ViewerProfile {
  userId: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarKey: string | null;
  role: ProfileRole;
  status: ProfileStatus;
  createdAt: number;
}

export interface AuthUserSeed {
  id: string;
  name: string;
  email: string;
}

export interface PublicContributorProfile {
  username: string;
  displayName: string;
  bio: string | null;
  avatarKey: string | null;
  createdAt: number;
  publishedRecipes: Array<{
    id: string;
    slug: string;
    title: string;
    description: string | null;
    prepTime: number | null;
    cookTime: number | null;
    servings: number | null;
    difficulty: "easy" | "medium" | "hard" | null;
    publishedAt: number | null;
  }>;
}

function isUniqueConstraintError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current != null; depth++) {
    const text =
      current instanceof Error ? current.message : typeof current === "string" ? current : "";
    if (text.toLowerCase().includes("unique")) {
      return true;
    }
    current =
      typeof current === "object" && "cause" in current
        ? (current as { cause?: unknown }).cause
        : null;
  }
  return false;
}

export function parseAdminBootstrapEmails(raw?: string | null): Set<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter((item) => item.length > 0),
  );
}

export async function getProfileByUserId(db: AppDb, userId: string): Promise<ViewerProfile | null> {
  const rows = await db
    .select({
      userId: schema.profiles.userId,
      username: schema.profiles.username,
      displayName: schema.profiles.displayName,
      bio: schema.profiles.bio,
      avatarKey: schema.profiles.avatarKey,
      role: schema.profiles.role,
      status: schema.profiles.status,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, userId))
    .limit(1);

  return rows[0] ?? null;
}

/**
 * Idempotently creates or retrieves the application profile for an authenticated
 * Better Auth user. Resolves username collisions and supports server-only
 * `ADMIN_BOOTSTRAP_EMAILS` provisioning for initial admin setup.
 */
export async function ensureProfileForUser(
  db: AppDb,
  authUser: AuthUserSeed,
  adminBootstrapEmailsRaw?: string | null,
): Promise<ViewerProfile> {
  const existing = await getProfileByUserId(db, authUser.id);
  if (existing) {
    return existing;
  }

  const adminEmails = parseAdminBootstrapEmails(adminBootstrapEmailsRaw);
  const initialRole: ProfileRole = adminEmails.has(authUser.email.trim().toLowerCase())
    ? "admin"
    : "member";

  const displayName = authUser.name.trim().slice(0, 60) || "Home Cook";
  const emailPrefix = authUser.email.split("@")[0] ?? "";
  let baseUsername = normalizeUsername(displayName || emailPrefix);
  if (RESERVED_USERNAMES.has(baseUsername)) {
    baseUsername = `cook_${baseUsername}`.slice(0, 24);
  }

  const now = Math.floor(Date.now() / 1000);

  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = attempt === 0 ? "" : `_${attempt + 1}`;
    const candidate = `${baseUsername.slice(0, 24 - suffix.length)}${suffix}`;

    try {
      await db
        .insert(schema.profiles)
        .values({
          userId: authUser.id,
          username: candidate,
          displayName,
          role: initialRole,
          status: "active",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoNothing({ target: schema.profiles.userId });

      const created = await getProfileByUserId(db, authUser.id);
      if (created) {
        return created;
      }
    } catch (error) {
      // Unique username collision — retry with next numeric suffix.
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
    }
  }

  // Fallback with random hex suffix if all sequential candidates were taken
  const fallbackUsername = `cook_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  await db
    .insert(schema.profiles)
    .values({
      userId: authUser.id,
      username: fallbackUsername,
      displayName,
      role: initialRole,
      status: "active",
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: schema.profiles.userId });

  const finalProfile = await getProfileByUserId(db, authUser.id);
  if (!finalProfile) {
    throw new Error("Failed to provision application profile.");
  }
  return finalProfile;
}

/**
 * Returns public contributor identity and published recipes ONLY.
 * Never queries or returns private email, OAuth account fields, drafts, hidden, or deleted recipes.
 */
export async function getPublicContributorProfile(
  db: AppDb,
  rawUsername: string,
): Promise<PublicContributorProfile | null> {
  const normalized = rawUsername.trim().toLowerCase();
  if (!normalized) return null;

  const profileRows = await db
    .select({
      userId: schema.profiles.userId,
      username: schema.profiles.username,
      displayName: schema.profiles.displayName,
      bio: schema.profiles.bio,
      avatarKey: schema.profiles.avatarKey,
      status: schema.profiles.status,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.username, normalized), eq(schema.profiles.status, "active")))
    .limit(1);

  const profile = profileRows[0];
  if (!profile) {
    return null;
  }

  const publishedRecipes = await db
    .select({
      id: schema.recipes.id,
      slug: schema.recipes.slug,
      title: schema.recipes.title,
      description: schema.recipes.description,
      prepTime: schema.recipes.prepTime,
      cookTime: schema.recipes.cookTime,
      servings: schema.recipes.servings,
      difficulty: schema.recipes.difficulty,
      publishedAt: schema.recipes.publishedAt,
    })
    .from(schema.recipes)
    .where(and(eq(schema.recipes.authorId, profile.userId), eq(schema.recipes.status, "published")))
    .orderBy(desc(schema.recipes.publishedAt), desc(schema.recipes.id))
    .limit(48);

  return {
    username: profile.username,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarKey: profile.avatarKey,
    createdAt: profile.createdAt,
    publishedRecipes,
  };
}

export type UpdateProfileResult =
  | { ok: true; profile: ViewerProfile }
  | { ok: false; fieldErrors?: Record<string, string>; formError?: string };

export async function updateMemberProfile(
  db: AppDb,
  actor: ViewerProfile,
  rawInput: ProfileUpdateInput,
): Promise<UpdateProfileResult> {
  if (actor.status !== "active") {
    return { ok: false, formError: "Your account is not permitted to update profile settings." };
  }

  const parsed = profileUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return { ok: false, fieldErrors };
  }

  const { displayName, username, bio } = parsed.data;

  // Check for username collision with another account
  const taken = await db
    .select({ userId: schema.profiles.userId })
    .from(schema.profiles)
    .where(and(eq(schema.profiles.username, username), ne(schema.profiles.userId, actor.userId)))
    .limit(1);

  if (taken.length > 0) {
    return {
      ok: false,
      fieldErrors: { username: "That username is already taken. Please choose another." },
    };
  }

  const now = Math.floor(Date.now() / 1000);
  try {
    await db
      .update(schema.profiles)
      .set({
        displayName,
        username,
        bio,
        updatedAt: now,
      })
      .where(and(eq(schema.profiles.userId, actor.userId), eq(schema.profiles.status, "active")));
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return {
        ok: false,
        fieldErrors: { username: "That username is already taken. Please choose another." },
      };
    }
    throw error;
  }

  const updated = await getProfileByUserId(db, actor.userId);
  if (!updated) {
    return { ok: false, formError: "Profile could not be loaded after saving." };
  }

  return { ok: true, profile: updated };
}
