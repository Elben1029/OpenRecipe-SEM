import type { MetadataRoute } from "next";
import { getCloudflareEnv, getD1Database } from "@/lib/cloudflare";
import { listPublishedSlugsForSitemap } from "@/features/discovery/service";

function getSiteOrigin(): string {
  const env = getCloudflareEnv() as unknown as { BETTER_AUTH_URL?: string };
  return (env.BETTER_AUTH_URL?.trim() || "https://openrecipe.workers.dev").replace(/\/+$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = getSiteOrigin();
  const baseEntries: MetadataRoute.Sitemap = [
    { url: `${origin}/`, changeFrequency: "daily", priority: 1 },
    { url: `${origin}/explore`, changeFrequency: "daily", priority: 0.9 },
    { url: `${origin}/categories`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${origin}/about`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/guidelines`, changeFrequency: "monthly", priority: 0.4 },
    { url: `${origin}/privacy`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${origin}/terms`, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const { recipes, categories } = await listPublishedSlugsForSitemap(getD1Database());
    const categoryEntries: MetadataRoute.Sitemap = categories.map((cat) => ({
      url: `${origin}/categories/${cat.slug}`,
      changeFrequency: "weekly",
      priority: 0.7,
    }));
    const recipeEntries: MetadataRoute.Sitemap = recipes.map((rec) => ({
      url: `${origin}/recipes/${rec.slug}`,
      lastModified: new Date(rec.updatedAt * 1000),
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    return [...baseEntries, ...categoryEntries, ...recipeEntries];
  } catch {
    return baseEntries;
  }
}
