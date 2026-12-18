import type { Metadata } from "next";
import Link from "next/link";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { RecipeCard } from "@/components/shared/recipe-card";
import { EmptyState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { getD1Database } from "@/lib/cloudflare";
import type { RecipeDifficulty } from "@/db/schema";
import {
  explorePublishedRecipes,
  listPublicCategoriesWithCounts,
} from "@/features/discovery/service";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Explore recipes",
  description:
    "Search and filter free community recipes by keyword, ingredient, cuisine, difficulty, and cooking time.",
};

interface ExplorePageProps {
  searchParams: Promise<{
    q?: string;
    category?: string;
    difficulty?: string;
    maxTime?: string;
    language?: string;
    sort?: string;
    page?: string;
  }>;
}

function buildExploreUrl(params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim().length > 0) {
      sp.set(k, v.trim());
    }
  }
  const qs = sp.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const category = params.category?.trim().toLowerCase() || undefined;
  const difficulty =
    params.difficulty === "easy" || params.difficulty === "medium" || params.difficulty === "hard"
      ? (params.difficulty as RecipeDifficulty)
      : undefined;
  const parsedMaxTime = params.maxTime ? Number(params.maxTime) : undefined;
  const maxTime =
    parsedMaxTime && Number.isFinite(parsedMaxTime) && parsedMaxTime > 0
      ? parsedMaxTime
      : undefined;
  const language = params.language?.trim().toLowerCase() || undefined;
  const sort: "latest" | "relevance" =
    params.sort === "relevance" && q ? "relevance" : q && !params.sort ? "relevance" : "latest";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const d1 = getD1Database();
  const [categories, result] = await Promise.all([
    listPublicCategoriesWithCounts(d1),
    explorePublishedRecipes(d1, {
      q,
      category,
      difficulty,
      maxTime,
      language,
      sort,
      page,
      pageSize: 12,
    }),
  ]);

  const hasActiveFilters = Boolean(q || category || difficulty || maxTime || language);

  const baseParams = {
    q: q || undefined,
    category,
    difficulty,
    maxTime: maxTime ? String(maxTime) : undefined,
    language,
    sort: params.sort,
  };

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Discover"
        title="Find your next favourite."
        description="Search by dish name, description, or ingredient keyword, and combine filters freely."
      />

      {/* Search & filter bar */}
      <form
        action="/explore"
        method="get"
        role="search"
        className="space-y-4 rounded-[16px] border border-border bg-card p-4 sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <label htmlFor="explore-search-input" className="sr-only">
            Search recipes or ingredients
          </label>
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="explore-search-input"
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Search recipes or ingredients (e.g., chicken, lime, sambal)..."
              className="min-h-11 w-full rounded-[10px] border border-border bg-background pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary"
            />
          </div>
          <Button type="submit">Search</Button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="filter-category"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Category
            </label>
            <select
              id="filter-category"
              name="category"
              defaultValue={category ?? ""}
              className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">All categories</option>
              {categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-difficulty"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Difficulty
            </label>
            <select
              id="filter-difficulty"
              name="difficulty"
              defaultValue={difficulty ?? ""}
              className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">Any difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-max-time"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Total time
            </label>
            <select
              id="filter-max-time"
              name="maxTime"
              defaultValue={maxTime ? String(maxTime) : ""}
              className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">Any duration</option>
              <option value="15">15 min or less</option>
              <option value="30">30 min or less</option>
              <option value="60">60 min or less</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-language"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Language
            </label>
            <select
              id="filter-language"
              name="language"
              defaultValue={language ?? ""}
              className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="">All languages</option>
              <option value="en">English</option>
              <option value="ms">Bahasa Melayu</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-sort"
              className="mb-1 block text-xs font-medium text-muted-foreground"
            >
              Sort by
            </label>
            <select
              id="filter-sort"
              name="sort"
              defaultValue={sort}
              className="min-h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground"
            >
              <option value="latest">Latest first</option>
              {q ? <option value="relevance">Most relevant</option> : null}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            <span>
              {result.total} {result.total === 1 ? "recipe" : "recipes"} found
              {q ? ` for "${q}"` : ""}
            </span>
          </p>
          <div className="flex items-center gap-2">
            {hasActiveFilters ? (
              <Button asChild variant="ghost" size="sm">
                <Link href="/explore">
                  <X className="size-3.5" aria-hidden="true" />
                  Clear filters
                </Link>
              </Button>
            ) : null}
            <Button type="submit" variant="secondary" size="sm">
              Apply filters
            </Button>
          </div>
        </div>
      </form>

      {/* Quick category chips */}
      {categories.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Link
            href={buildExploreUrl({ ...baseParams, category: undefined, page: undefined })}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
              !category
                ? "border-primary bg-primary text-white"
                : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
            )}
          >
            All
          </Link>
          {categories.slice(0, 8).map((cat) => (
            <Link
              key={cat.slug}
              href={buildExploreUrl({ ...baseParams, category: cat.slug, page: undefined })}
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors",
                category === cat.slug
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {cat.name}
            </Link>
          ))}
        </div>
      ) : null}

      {/* Results grid or empty state */}
      {result.items.length === 0 ? (
        <EmptyState
          title="No matching recipes found"
          description={
            hasActiveFilters
              ? "Try broader keywords or clear some filters to explore more community recipes."
              : "No recipes have been published yet. Share the first dish with the community."
          }
          primaryAction={
            hasActiveFilters
              ? { label: "Clear all filters", href: "/explore" }
              : { label: "Share a recipe", href: "/create-recipe" }
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {result.items.map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} />
            ))}
          </div>

          {result.totalPages > 1 ? (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between border-t border-border pt-6"
            >
              <Button asChild variant="secondary" disabled={result.page <= 1}>
                <Link
                  href={buildExploreUrl({
                    ...baseParams,
                    page: String(Math.max(1, result.page - 1)),
                  })}
                  aria-disabled={result.page <= 1}
                  className={result.page <= 1 ? "pointer-events-none opacity-50" : undefined}
                >
                  Previous
                </Link>
              </Button>

              <p className="text-sm text-muted-foreground">
                Page {result.page} of {result.totalPages}
              </p>

              <Button asChild variant="secondary" disabled={result.page >= result.totalPages}>
                <Link
                  href={buildExploreUrl({
                    ...baseParams,
                    page: String(Math.min(result.totalPages, result.page + 1)),
                  })}
                  aria-disabled={result.page >= result.totalPages}
                  className={
                    result.page >= result.totalPages ? "pointer-events-none opacity-50" : undefined
                  }
                >
                  Next
                </Link>
              </Button>
            </nav>
          ) : null}
        </>
      )}
    </Container>
  );
}
