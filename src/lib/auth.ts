import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createDb, schema } from "@/db/client";
import { getCloudflareEnv } from "@/lib/cloudflare";

export interface AuthRuntimeEnv {
  DB: D1Database;
  BETTER_AUTH_SECRET?: string;
  BETTER_AUTH_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_BOOTSTRAP_EMAILS?: string;
}

/**
 * Request-scoped Better Auth factory bound to Cloudflare D1.
 * Google OAuth 2.0 is the sole authentication provider in the MVP (FR-01).
 */
export function createAuth(runtimeEnv: AuthRuntimeEnv) {
  const db = createDb(runtimeEnv.DB);
  const googleClientId = runtimeEnv.GOOGLE_CLIENT_ID?.trim() ?? "";
  const googleClientSecret = runtimeEnv.GOOGLE_CLIENT_SECRET?.trim() ?? "";

  return betterAuth({
    secret: runtimeEnv.BETTER_AUTH_SECRET,
    baseURL: runtimeEnv.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema,
    }),
    emailAndPassword: {
      enabled: false,
    },
    socialProviders:
      googleClientId && googleClientSecret
        ? {
            google: {
              clientId: googleClientId,
              clientSecret: googleClientSecret,
              scope: ["openid", "email", "profile"],
            },
          }
        : undefined,
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
  });
}

export function getAuth() {
  const env = getCloudflareEnv() as unknown as AuthRuntimeEnv;
  return createAuth(env);
}

export function isGoogleAuthConfigured(): boolean {
  const env = getCloudflareEnv() as unknown as AuthRuntimeEnv;
  return Boolean(
    env.BETTER_AUTH_SECRET?.trim() &&
    env.GOOGLE_CLIENT_ID?.trim() &&
    env.GOOGLE_CLIENT_SECRET?.trim(),
  );
}
