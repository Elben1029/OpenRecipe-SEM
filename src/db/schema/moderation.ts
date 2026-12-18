import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { profiles } from "./profiles";
import { recipes } from "./recipes";

export const REPORT_STATUSES = ["pending", "reviewing", "resolved", "dismissed"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const CLEANUP_BUCKETS = ["recipe_images", "avatars"] as const;
export type CleanupBucket = (typeof CLEANUP_BUCKETS)[number];

export const reports = sqliteTable(
  "reports",
  {
    id: text("id").primaryKey(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    recipeId: text("recipe_id")
      .notNull()
      .references(() => recipes.id, { onDelete: "restrict" }),
    reason: text("reason").notNull(),
    description: text("description"),
    status: text("status").$type<ReportStatus>().notNull().default("pending"),
    reviewedBy: text("reviewed_by").references(() => profiles.userId, { onDelete: "restrict" }),
    resolution: text("resolution"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
    reviewedAt: integer("reviewed_at"),
  },
  (table) => [
    check(
      "reports_status_check",
      sql`${table.status} IN ('pending', 'reviewing', 'resolved', 'dismissed')`,
    ),
    index("reports_status_created_idx").on(table.status, table.createdAt),
    index("reports_recipe_idx").on(table.recipeId),
  ],
);

export const moderationLogs = sqliteTable(
  "moderation_logs",
  {
    id: text("id").primaryKey(),
    adminId: text("admin_id")
      .notNull()
      .references(() => profiles.userId, { onDelete: "restrict" }),
    recipeId: text("recipe_id").references(() => recipes.id, { onDelete: "restrict" }),
    targetUserId: text("target_user_id").references(() => profiles.userId, {
      onDelete: "restrict",
    }),
    reportId: text("report_id").references(() => reports.id, { onDelete: "restrict" }),
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    previousStatus: text("previous_status"),
    newStatus: text("new_status"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    check(
      "moderation_logs_single_target_check",
      sql`(${table.recipeId} IS NOT NULL AND ${table.targetUserId} IS NULL) OR (${table.recipeId} IS NULL AND ${table.targetUserId} IS NOT NULL)`,
    ),
    index("moderation_logs_admin_created_idx").on(table.adminId, table.createdAt),
    index("moderation_logs_recipe_idx").on(table.recipeId),
    index("moderation_logs_target_user_idx").on(table.targetUserId),
  ],
);

/**
 * Operational queue for durable R2 cleanup retries when cross-service D1/R2
 * writes or object replacements fail (Document 04 §1 & §11).
 */
export const storageCleanupQueue = sqliteTable(
  "storage_cleanup_queue",
  {
    id: text("id").primaryKey(),
    bucket: text("bucket").$type<CleanupBucket>().notNull(),
    objectKey: text("object_key").notNull().unique(),
    reason: text("reason").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
    nextRetryAt: integer("next_retry_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    check("storage_cleanup_bucket_check", sql`${table.bucket} IN ('recipe_images', 'avatars')`),
    check("storage_cleanup_attempts_check", sql`${table.attempts} >= 0`),
    index("storage_cleanup_next_retry_idx").on(table.nextRetryAt),
  ],
);
