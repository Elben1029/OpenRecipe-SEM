import type { MetadataRoute } from "next";
import { getCloudflareEnv } from "@/lib/cloudflare";

export default function robots(): MetadataRoute.Robots {
  const env = getCloudflareEnv() as unknown as { BETTER_AUTH_URL?: string };
  const origin = (env.BETTER_AUTH_URL?.trim() || "https://openrecipe.workers.dev").replace(
    /\/+$/,
    "",
  );

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/explore",
          "/categories",
          "/recipes/",
          "/users/",
          "/about",
          "/guidelines",
          "/privacy",
          "/terms",
        ],
        disallow: [
          "/api/",
          "/admin",
          "/cookbook",
          "/create-recipe",
          "/login",
          "/my-recipes",
          "/settings",
        ],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
