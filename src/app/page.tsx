import Link from "next/link";
import { ArrowRight, Search, UtensilsCrossed } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { RecipeCard } from "@/components/shared/recipe-card";
import { EmptyState } from "@/components/shared/state-views";
import { getD1Database } from "@/lib/cloudflare";
import { getHomepageData } from "@/features/discovery/service";

export default async function HomePage() {
  const { categories, latestRecipes } = await getHomepageData(getD1Database());
  const heroRecipe = latestRecipes[0] ?? null;

  return (
    <div className="space-y-16 py-8 sm:py-12 lg:space-y-20 lg:py-16">
      {/* Split hero on desktop, compact hero on mobile (Document 05 §04) */}
      <Container>
        <section
          aria-labelledby="hero-heading"
          className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12"
        >
          <div className="order-2 space-y-6 lg:order-1 lg:col-span-6">
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase">
                A kitchen for everyone
              </p>
              <h1
                id="hero-heading"
                className="font-serif text-[36px] leading-[1.1] font-medium tracking-tight text-primary sm:text-[48px] lg:text-[58px]"
              >
                Good food is meant to be shared.
              </h1>
              <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
                Discover homemade favourites, preserve family dishes, and cook without accounts or
                paywalls.
              </p>
            </div>

            <form
              action="/explore"
              method="get"
              role="search"
              className="flex flex-col gap-3 sm:flex-row"
            >
              <label htmlFor="home-recipe-search" className="sr-only">
                What would you like to cook?
              </label>
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  id="home-recipe-search"
                  name="q"
                  type="search"
                  placeholder="What would you like to cook?"
                  className="min-h-12 w-full rounded-[10px] border border-border bg-card pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-primary"
                />
              </div>
              <Button type="submit" size="lg" className="sm:w-auto">
                Explore recipes
              </Button>
            </form>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            {heroRecipe?.imageUrl ? (
              <Link
                href={`/recipes/${heroRecipe.slug}`}
                className="group relative block aspect-[16/9] w-full overflow-hidden rounded-[16px] border border-border bg-secondary lg:aspect-[4/3]"
              >
                <img
                  src={heroRecipe.imageUrl}
                  alt={heroRecipe.imageAlt || heroRecipe.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                />
                <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-[#262B26]/75 to-transparent p-5 text-white">
                  <p className="text-xs font-medium tracking-[0.08em] uppercase opacity-90">
                    Fresh from the community
                  </p>
                  <p className="mt-0.5 font-serif text-xl font-medium">{heroRecipe.title}</p>
                </div>
              </Link>
            ) : (
              <div className="relative flex aspect-[16/9] w-full flex-col items-center justify-center overflow-hidden rounded-[16px] border border-border bg-secondary p-8 text-center lg:aspect-[4/3]">
                <div className="flex h-24 w-24 items-center justify-center rounded-full border border-primary/20 bg-background/85 shadow-xs">
                  <UtensilsCrossed className="size-10 text-accent" aria-hidden="true" />
                </div>
                <p className="mt-4 font-serif text-lg font-medium text-primary">
                  Community Food Photography
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Homemade recipes shared by cooks from every kitchen.
                </p>
              </div>
            )}
          </div>
        </section>
      </Container>

      {/* Explore by category strip */}
      {categories.length > 0 ? (
        <Container>
          <section aria-labelledby="categories-heading" className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2
                id="categories-heading"
                className="font-serif text-2xl font-medium text-primary sm:text-[30px]"
              >
                Explore by category
              </h2>
              <Link
                href="/categories"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                All categories
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 10).map((category) => (
                <Link
                  key={category.slug}
                  href={`/categories/${category.slug}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/60 hover:text-primary"
                >
                  <span>{category.name}</span>
                  {category.recipeCount > 0 ? (
                    <span className="text-xs text-muted-foreground">{category.recipeCount}</span>
                  ) : null}
                </Link>
              ))}
            </div>
          </section>
        </Container>
      ) : null}

      {/* Fresh from the community grid */}
      <Container>
        <section aria-labelledby="latest-heading" className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="latest-heading"
              className="font-serif text-2xl font-medium text-primary sm:text-[30px]"
            >
              Fresh from the community
            </h2>
            <Link
              href="/explore"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
            >
              View all
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {latestRecipes.length === 0 ? (
            <EmptyState
              title="No published recipes yet"
              description="Be the first to share a favourite everyday meal or traditional family recipe."
              primaryAction={{ label: "Share a recipe", href: "/create-recipe" }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {latestRecipes.map((recipe) => (
                <RecipeCard key={recipe.id} recipe={recipe} />
              ))}
            </div>
          )}
        </section>
      </Container>

      {/* Contribution callout */}
      <Container>
        <section
          aria-labelledby="contribute-heading"
          className="flex flex-col items-start justify-between gap-6 rounded-[16px] border border-border bg-secondary/70 p-6 sm:flex-row sm:items-center sm:p-8 lg:p-10"
        >
          <div className="max-w-xl space-y-2">
            <h2
              id="contribute-heading"
              className="font-serif text-2xl font-medium text-primary sm:text-[28px]"
            >
              Have a recipe worth preserving?
            </h2>
            <p className="text-sm text-foreground/85 sm:text-base">
              Share everyday meals and traditional family recipes with the community. Sign in with
              Google only when you are ready to publish or save favourites.
            </p>
          </div>
          <Button asChild size="lg" className="shrink-0">
            <Link href="/create-recipe">Share a recipe</Link>
          </Button>
        </section>
      </Container>
    </div>
  );
}
