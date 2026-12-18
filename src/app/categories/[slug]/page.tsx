import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { RecipeCard } from "@/components/shared/recipe-card";
import { EmptyState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { getD1Database } from "@/lib/cloudflare";
import { explorePublishedRecipes, getCategoryBySlug } from "@/features/discovery/service";

interface CategoryDetailPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}

export async function generateMetadata({ params }: CategoryDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(getD1Database(), slug);
  if (!category) {
    return { title: "Category not found" };
  }
  return {
    title: `${category.name} recipes`,
    description:
      category.description ?? `Browse free community ${category.name} recipes on OpenRecipe.`,
  };
}

export default async function CategoryDetailPage({
  params,
  searchParams,
}: CategoryDetailPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const d1 = getD1Database();
  const category = await getCategoryBySlug(d1, slug);
  if (!category) {
    notFound();
  }

  const result = await explorePublishedRecipes(d1, {
    category: category.slug,
    sort: "latest",
    page,
    pageSize: 12,
  });

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <div>
        <Link
          href="/categories"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          All categories
        </Link>
      </div>

      <PageHeader
        eyebrow={`${result.total} ${result.total === 1 ? "recipe" : "recipes"}`}
        title={category.name}
        description={category.description ?? undefined}
      />

      {result.items.length === 0 ? (
        <EmptyState
          title={`No ${category.name} recipes yet`}
          description="Share a recipe in this category or explore other community dishes."
          primaryAction={{ label: "Share a recipe", href: "/create-recipe" }}
          secondaryAction={{ label: "Explore all recipes", href: "/explore" }}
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
              aria-label="Category pagination"
              className="flex items-center justify-between border-t border-border pt-6"
            >
              <Button asChild variant="secondary" disabled={result.page <= 1}>
                <Link
                  href={`/categories/${category.slug}?page=${Math.max(1, result.page - 1)}`}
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
                  href={`/categories/${category.slug}?page=${Math.min(result.totalPages, result.page + 1)}`}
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
