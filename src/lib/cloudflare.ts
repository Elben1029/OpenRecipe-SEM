import { env } from "cloudflare:workers";

/**
 * Returns the typed Cloudflare Workers environment bindings for the current request.
 * Must only be called from server-side code (Server Components, Server Actions, Route Handlers).
 */
export function getCloudflareEnv(): Env {
  return env;
}

export function getD1Database(): D1Database {
  return getCloudflareEnv().DB;
}

export function getRecipeImagesBucket(): R2Bucket {
  return getCloudflareEnv().RECIPE_IMAGES;
}

export function getAvatarsBucket(): R2Bucket {
  return getCloudflareEnv().AVATARS;
}
