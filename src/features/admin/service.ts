import { and, asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { createDb, schema } from "@/db/client";
import { buildFtsDeleteStatement, buildFtsUpsertStatements } from "@/db/fts";
import {
  CATEGORY_TYPES,
  type CategoryType,
  type ProfileStatus,
  type RecipeStatus,
  type ReportStatus,
} from "@/db/schema";
import type { ViewerProfile } from "@/features/profiles/service";
import { slugifyRecipeTitle } from "@/features/recipes/validation";
import { checkReportRateLimit } from "@/lib/security";

export const REPORT_REASONS = [
  "spam",
  "copyright",
  "unsafe_instructions",
  "inappropriate",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const reportSubmissionSchema = z.object({
  recipeId: z.string().min(1),
  reason: z.enum(REPORT_REASONS, { message: "Select a valid report reason." }),
  description: z
    .string()
    .trim()
    .max(600, "Details must be 600 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export const moderationReasonSchema = z
  .string()
  .trim()
  .min(5, "Please provide a clear moderation reason (at least 5 characters).")
  .max(500, "Moderation reason must be 500 characters or fewer.");

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Category name must be at least 2 characters.")
    .max(50, "Category name must be 50 characters or fewer."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v && v.length > 0 ? slugifyRecipeTitle(v) : "")),
  type: z.enum(CATEGORY_TYPES, { message: "Select a valid category type." }),
  description: z
    .string()
    .trim()
    .max(200, "Description must be 200 characters or fewer.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type AdminActionResult<T = Record<string, never>> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND" | "VALIDATION_ERROR" | "RATE_LIMITED";
      message: string;
    };

function isAdmin(actor: ViewerProfile): boolean {
  return actor.status === "active" && actor.role === "admin";
}

export async function submitRecipeReport(
  d1: D1Database,
  actor: ViewerProfile,
  rawInput: { recipeId: string; reason: string; description?: string },
): Promise<AdminActionResult<{ reportId: string }>> {
  if (actor.status !== "active") {
    return { ok: false, code: "FORBIDDEN", message: "Suspended accounts cannot submit reports." };
  }

  const parsed = reportSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid report input.",
    };
  }

  const rate = await checkReportRateLimit(d1, actor.userId);
  if (!rate.allowed) {
    return { ok: false, code: "RATE_LIMITED", message: rate.message ?? "Rate limit exceeded." };
  }

  const db = createDb(d1);
  const recipeRows = await db
    .select({ id: schema.recipes.id, status: schema.recipes.status })
    .from(schema.recipes)
    .where(eq(schema.recipes.id, parsed.data.recipeId))
    .limit(1);

  if (!recipeRows[0] || recipeRows[0].status !== "published") {
    return { ok: false, code: "NOT_FOUND", message: "Published recipe not found." };
  }

  // Prevent duplicate pending report by the same member for the same recipe
  const dup = await db
    .select({ id: schema.reports.id })
    .from(schema.reports)
    .where(
      and(
        eq(schema.reports.reporterId, actor.userId),
        eq(schema.reports.recipeId, parsed.data.recipeId),
        eq(schema.reports.status, "pending"),
      ),
    )
    .limit(1);

  if (dup.length > 0) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "You already have a pending report for this recipe.",
    };
  }

  const reportId = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await d1
    .prepare(
      `INSERT INTO reports (id, reporter_id, recipe_id, reason, description, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
    )
    .bind(
      reportId,
      actor.userId,
      parsed.data.recipeId,
      parsed.data.reason,
      parsed.data.description,
      now,
    )
    .run();

  return { ok: true, data: { reportId } };
}

/**
 * Atomically hides or restores a recipe, synchronizes FTS5, records an immutable
 * `moderation_logs` entry, and optionally resolves an associated report (MOD-02, MOD-08).
 */
export async function moderateRecipeVisibility(
  d1: D1Database,
  actor: ViewerProfile,
  params: {
    recipeId: string;
    targetStatus: "hidden" | "published";
    reason: string;
    reportId?: string;
  },
): Promise<AdminActionResult<{ recipeId: string; status: RecipeStatus }>> {
  if (!isAdmin(actor)) {
    return { ok: false, code: "FORBIDDEN", message: "Administrator permissions are required." };
  }

  const parsedReason = moderationReasonSchema.safeParse(params.reason);
  if (!parsedReason.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsedReason.error.issues[0]?.message ?? "Moderation reason is required.",
    };
  }

  const db = createDb(d1);
  const recipeRows = await db
    .select()
    .from(schema.recipes)
    .where(eq(schema.recipes.id, params.recipeId))
    .limit(1);

  const recipe = recipeRows[0];
  if (!recipe || recipe.status === "deleted") {
    return { ok: false, code: "NOT_FOUND", message: "Recipe not found." };
  }

  const now = Math.floor(Date.now() / 1000);
  const logId = crypto.randomUUID();
  const action = params.targetStatus === "hidden" ? "hide_recipe" : "restore_recipe";

  const stmts: D1PreparedStatement[] = [
    d1
      .prepare(`UPDATE recipes SET status = ?, updated_at = ?, version = version + 1 WHERE id = ?`)
      .bind(params.targetStatus, now, recipe.id),
  ];

  if (params.targetStatus === "hidden") {
    stmts.push(buildFtsDeleteStatement(d1, recipe.id));
  } else {
    const ingRows = await db
      .select({ name: schema.ingredients.name })
      .from(schema.recipeIngredients)
      .innerJoin(
        schema.ingredients,
        eq(schema.recipeIngredients.ingredientId, schema.ingredients.id),
      )
      .where(eq(schema.recipeIngredients.recipeId, recipe.id));

    stmts.push(
      ...buildFtsUpsertStatements(d1, {
        recipeId: recipe.id,
        title: recipe.title,
        description: recipe.description ?? "",
        ingredientNames: ingRows.map((i) => i.name),
      }),
    );
  }

  if (params.reportId) {
    stmts.push(
      d1
        .prepare(
          `UPDATE reports SET status = 'resolved', reviewed_by = ?, resolution = ?, reviewed_at = ?
           WHERE id = ? AND recipe_id = ?`,
        )
        .bind(actor.userId, parsedReason.data, now, params.reportId, recipe.id),
    );
  }

  stmts.push(
    d1
      .prepare(
        `INSERT INTO moderation_logs (
          id, admin_id, recipe_id, target_user_id, report_id,
          action, reason, previous_status, new_status, created_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        logId,
        actor.userId,
        recipe.id,
        params.reportId ?? null,
        action,
        parsedReason.data,
        recipe.status,
        params.targetStatus,
        now,
      ),
  );

  await d1.batch(stmts);
  return { ok: true, data: { recipeId: recipe.id, status: params.targetStatus } };
}

export async function reviewReport(
  d1: D1Database,
  actor: ViewerProfile,
  params: {
    reportId: string;
    outcome: "resolved" | "dismissed";
    resolution: string;
  },
): Promise<AdminActionResult<{ reportId: string; status: ReportStatus }>> {
  if (!isAdmin(actor)) {
    return { ok: false, code: "FORBIDDEN", message: "Administrator permissions are required." };
  }

  const parsedResolution = moderationReasonSchema.safeParse(params.resolution);
  if (!parsedResolution.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsedResolution.error.issues[0]?.message ?? "Resolution note is required.",
    };
  }

  const db = createDb(d1);
  const rows = await db
    .select()
    .from(schema.reports)
    .where(eq(schema.reports.id, params.reportId))
    .limit(1);

  const report = rows[0];
  if (!report) {
    return { ok: false, code: "NOT_FOUND", message: "Report not found." };
  }

  const now = Math.floor(Date.now() / 1000);
  await d1.batch([
    d1
      .prepare(
        `UPDATE reports SET status = ?, reviewed_by = ?, resolution = ?, reviewed_at = ? WHERE id = ?`,
      )
      .bind(params.outcome, actor.userId, parsedResolution.data, now, report.id),
    d1
      .prepare(
        `INSERT INTO moderation_logs (
          id, admin_id, recipe_id, target_user_id, report_id,
          action, reason, previous_status, new_status, created_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        actor.userId,
        report.recipeId,
        report.id,
        params.outcome === "dismissed" ? "dismiss_report" : "resolve_report",
        parsedResolution.data,
        report.status,
        params.outcome,
        now,
      ),
  ]);

  return { ok: true, data: { reportId: report.id, status: params.outcome } };
}

/**
 * Atomically suspends or restores a user account, revokes active sessions on suspension,
 * and appends an audit log entry (MOD-04, SEC-04).
 */
export async function moderateUserAccount(
  d1: D1Database,
  actor: ViewerProfile,
  params: {
    targetUserId: string;
    targetStatus: "suspended" | "active";
    reason: string;
  },
): Promise<AdminActionResult<{ userId: string; status: ProfileStatus }>> {
  if (!isAdmin(actor)) {
    return { ok: false, code: "FORBIDDEN", message: "Administrator permissions are required." };
  }
  if (params.targetUserId === actor.userId) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "You cannot suspend or modify your own administrator account.",
    };
  }

  const parsedReason = moderationReasonSchema.safeParse(params.reason);
  if (!parsedReason.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsedReason.error.issues[0]?.message ?? "Moderation reason is required.",
    };
  }

  const db = createDb(d1);
  const rows = await db
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.userId, params.targetUserId))
    .limit(1);

  const target = rows[0];
  if (!target) {
    return { ok: false, code: "NOT_FOUND", message: "User profile not found." };
  }

  const now = Math.floor(Date.now() / 1000);
  const stmts: D1PreparedStatement[] = [
    d1
      .prepare("UPDATE profiles SET status = ?, updated_at = ? WHERE user_id = ?")
      .bind(params.targetStatus, now, target.userId),
    d1
      .prepare(
        `INSERT INTO moderation_logs (
          id, admin_id, recipe_id, target_user_id, report_id,
          action, reason, previous_status, new_status, created_at
        ) VALUES (?, ?, NULL, ?, NULL, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        actor.userId,
        target.userId,
        params.targetStatus === "suspended" ? "suspend_user" : "restore_user",
        parsedReason.data,
        target.status,
        params.targetStatus,
        now,
      ),
  ];

  // Immediately revoke existing Better Auth sessions when suspending an account
  if (params.targetStatus === "suspended") {
    stmts.push(d1.prepare("DELETE FROM session WHERE user_id = ?").bind(target.userId));
  }

  await d1.batch(stmts);
  return { ok: true, data: { userId: target.userId, status: params.targetStatus } };
}

export async function createAdminCategory(
  d1: D1Database,
  actor: ViewerProfile,
  rawInput: { name: string; slug?: string; type: CategoryType; description?: string },
): Promise<AdminActionResult<{ id: string; slug: string }>> {
  if (!isAdmin(actor)) {
    return { ok: false, code: "FORBIDDEN", message: "Administrator permissions are required." };
  }

  const parsed = categoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid category data.",
    };
  }

  const slug = parsed.data.slug || slugifyRecipeTitle(parsed.data.name);
  const db = createDb(d1);
  const existing = await db
    .select({ id: schema.categories.id })
    .from(schema.categories)
    .where(eq(schema.categories.slug, slug))
    .limit(1);

  if (existing.length > 0) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "A category with this slug already exists.",
    };
  }

  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await d1
    .prepare(
      `INSERT INTO categories (id, name, slug, type, description, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    )
    .bind(id, parsed.data.name, slug, parsed.data.type, parsed.data.description, now)
    .run();

  return { ok: true, data: { id, slug } };
}

export async function toggleCategoryActive(
  d1: D1Database,
  actor: ViewerProfile,
  categoryId: string,
  isActive: boolean,
): Promise<AdminActionResult<{ id: string; isActive: boolean }>> {
  if (!isAdmin(actor)) {
    return { ok: false, code: "FORBIDDEN", message: "Administrator permissions are required." };
  }

  const result = await d1
    .prepare("UPDATE categories SET is_active = ? WHERE id = ?")
    .bind(isActive ? 1 : 0, categoryId)
    .run();

  if ((result.meta?.changes ?? 0) === 0) {
    return { ok: false, code: "NOT_FOUND", message: "Category not found." };
  }

  return { ok: true, data: { id: categoryId, isActive } };
}

export async function getAdminOverview(d1: D1Database) {
  const [countsRow, pendingReports, recentLogs] = await Promise.all([
    d1
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM recipes WHERE status = 'published') AS published_recipes,
          (SELECT COUNT(*) FROM profiles WHERE status = 'active') AS active_members,
          (SELECT COUNT(*) FROM reports WHERE status = 'pending') AS pending_reports,
          (SELECT COUNT(*) FROM recipes WHERE status = 'hidden') AS hidden_recipes`,
      )
      .first<{
        published_recipes: number;
        active_members: number;
        pending_reports: number;
        hidden_recipes: number;
      }>(),
    listAdminReports(d1, "pending"),
    listModerationLogs(d1, 10),
  ]);

  return {
    counts: {
      publishedRecipes: Number(countsRow?.published_recipes ?? 0),
      activeMembers: Number(countsRow?.active_members ?? 0),
      pendingReports: Number(countsRow?.pending_reports ?? 0),
      hiddenRecipes: Number(countsRow?.hidden_recipes ?? 0),
    },
    pendingReports: pendingReports.slice(0, 10),
    recentLogs,
  };
}

export async function listAdminReports(d1: D1Database, status?: ReportStatus) {
  const db = createDb(d1);
  const query = db
    .select({
      id: schema.reports.id,
      reason: schema.reports.reason,
      description: schema.reports.description,
      status: schema.reports.status,
      resolution: schema.reports.resolution,
      createdAt: schema.reports.createdAt,
      recipeId: schema.recipes.id,
      recipeTitle: schema.recipes.title,
      recipeSlug: schema.recipes.slug,
      recipeStatus: schema.recipes.status,
      reporterUsername: schema.profiles.username,
    })
    .from(schema.reports)
    .innerJoin(schema.recipes, eq(schema.reports.recipeId, schema.recipes.id))
    .innerJoin(schema.profiles, eq(schema.reports.reporterId, schema.profiles.userId));

  if (status) {
    return query
      .where(eq(schema.reports.status, status))
      .orderBy(desc(schema.reports.createdAt))
      .limit(50);
  }
  return query.orderBy(desc(schema.reports.createdAt)).limit(50);
}

export async function listAdminRecipes(d1: D1Database, statusFilter?: RecipeStatus) {
  const db = createDb(d1);
  const base = db
    .select({
      id: schema.recipes.id,
      title: schema.recipes.title,
      slug: schema.recipes.slug,
      status: schema.recipes.status,
      updatedAt: schema.recipes.updatedAt,
      authorUsername: schema.profiles.username,
      authorDisplayName: schema.profiles.displayName,
    })
    .from(schema.recipes)
    .innerJoin(schema.profiles, eq(schema.recipes.authorId, schema.profiles.userId));

  if (statusFilter) {
    return base
      .where(eq(schema.recipes.status, statusFilter))
      .orderBy(desc(schema.recipes.updatedAt))
      .limit(50);
  }
  return base.orderBy(desc(schema.recipes.updatedAt)).limit(50);
}

export async function listAdminUsers(d1: D1Database) {
  const db = createDb(d1);
  return db
    .select({
      userId: schema.profiles.userId,
      username: schema.profiles.username,
      displayName: schema.profiles.displayName,
      role: schema.profiles.role,
      status: schema.profiles.status,
      createdAt: schema.profiles.createdAt,
    })
    .from(schema.profiles)
    .orderBy(desc(schema.profiles.createdAt))
    .limit(50);
}

export async function listAdminCategories(d1: D1Database) {
  const db = createDb(d1);
  return db
    .select()
    .from(schema.categories)
    .orderBy(asc(schema.categories.type), asc(schema.categories.name));
}

export async function listModerationLogs(d1: D1Database, limit = 25) {
  const db = createDb(d1);
  return db
    .select({
      id: schema.moderationLogs.id,
      action: schema.moderationLogs.action,
      reason: schema.moderationLogs.reason,
      previousStatus: schema.moderationLogs.previousStatus,
      newStatus: schema.moderationLogs.newStatus,
      recipeId: schema.moderationLogs.recipeId,
      targetUserId: schema.moderationLogs.targetUserId,
      createdAt: schema.moderationLogs.createdAt,
      adminUsername: schema.profiles.username,
    })
    .from(schema.moderationLogs)
    .innerJoin(schema.profiles, eq(schema.moderationLogs.adminId, schema.profiles.userId))
    .orderBy(desc(schema.moderationLogs.createdAt))
    .limit(limit);
}
