/**
 * CLI-only Better Auth configuration used strictly for generating the Drizzle
 * authentication schema (`npx auth generate --config src/lib/auth-cli.ts`).
 *
 * Runtime authentication in Cloudflare Workers uses a request-scoped factory
 * bound to `env.DB` (implemented in Stage D04).
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { drizzle } from "drizzle-orm/d1";

// Dummy D1 handle used solely so Better Auth CLI can inspect the SQLite/Drizzle dialect.
const cliDb = drizzle({} as D1Database);

export const auth = betterAuth({
  database: drizzleAdapter(cliDb, {
    provider: "sqlite",
  }),
  emailAndPassword: {
    enabled: false,
  },
  socialProviders: {
    google: {
      clientId: "cli-placeholder-client-id",
      clientSecret: "cli-placeholder-client-secret",
    },
  },
});
