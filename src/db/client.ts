import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "./schema";

export type AppDb = DrizzleD1Database<typeof schema>;

/**
 * Creates a Drizzle ORM client from an explicit D1Database handle.
 * Runtime-agnostic so it works in both Cloudflare Workers and Node/Miniflare tests.
 */
export function createDb(d1: D1Database): AppDb {
  return drizzle(d1, { schema });
}

export { schema };
