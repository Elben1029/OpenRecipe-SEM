import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

export const PROFILE_ROLES = ["member", "admin"] as const;
export type ProfileRole = (typeof PROFILE_ROLES)[number];

export const PROFILE_STATUSES = ["active", "suspended", "deleted"] as const;
export type ProfileStatus = (typeof PROFILE_STATUSES)[number];

export const profiles = sqliteTable(
  "profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "restrict" }),
    username: text("username").notNull().unique(),
    displayName: text("display_name").notNull(),
    bio: text("bio"),
    avatarKey: text("avatar_key"),
    role: text("role").$type<ProfileRole>().notNull().default("member"),
    status: text("status").$type<ProfileStatus>().notNull().default("active"),
    createdAt: integer("created_at")
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at")
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    check("profiles_role_check", sql`${table.role} IN ('member', 'admin')`),
    check("profiles_status_check", sql`${table.status} IN ('active', 'suspended', 'deleted')`),
  ],
);
