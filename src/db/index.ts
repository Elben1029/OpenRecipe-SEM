import { getD1Database } from "@/lib/cloudflare";
import { createDb, schema, type AppDb } from "./client";

/**
 * Creates a request-scoped Drizzle ORM client bound to the current Worker's `env.DB`.
 */
export function getDb(d1?: D1Database): AppDb {
  return createDb(d1 ?? getD1Database());
}

export { createDb, schema, type AppDb };
