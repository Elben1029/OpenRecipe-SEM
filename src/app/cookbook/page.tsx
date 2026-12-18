import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, X } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, PermissionDeniedState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { getD1Database } from "@/lib/cloudflare";
import { getCurrentViewer } from "@/lib/permissions";
import { listCookbookRecipes } from "@/features/cookbook/service";
import { CookbookGrid } from "@/features/cookbook/components/cookbook-grid";

export const metadata: Metadata = {
  title: "My Cookbook",
  robots: { index: false, follow: false },
};

interface CookbookPageProps {
  searchParams: Promise<{ q?: string }>;
}

export default async function CookbookPage({ searchParams }: CookbookPageProps) {
  const viewer = await getCurrentViewer();
  if (!viewer) {
    redirect("/login?returnTo=/cookbook");
  }
  if (viewer.status !== "active") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Account restricted"
          description="Your account is currently suspended and cannot access cookbook bookmarks."
          showSignIn={false}
        />
      </Container>
    );
  }

  const params = await searchParams;
  const q = params.q?.trim() ?? "";
  const recipes = await listCookbookRecipes(getD1Database(), viewer, q);

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Saved library"
        title="My Cookbook"
        description="All the recipes you love, in one place."
      />

      <form
        action="/cookbook"
        method="get"
        role="search"
        className="flex flex-col gap-3 sm:flex-row"
      >
        <label htmlFor="cookbook-search" className="sr-only">
          Search saved recipes
        </label>
        <div className="relative flex-1 max-w-xl">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="cookbook-search"
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Search your saved recipes..."
            className="min-h-11 w-full rounded-[10px] border border-border bg-card pr-4 pl-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:border-primary"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button type="submit" variant="secondary">
            Search
          </Button>
          {q ? (
            <Button asChild variant="ghost">
              <Link href="/cookbook">
                <X className="size-4" aria-hidden="true" />
                Clear
              </Link>
            </Button>
          ) : null}
        </div>
      </form>

      {recipes.length === 0 && q ? (
        <EmptyState
          title="No saved recipes match your search"
          description={`We could not find "${q}" in your cookbook.`}
          primaryAction={{ label: "Show all saved recipes", href: "/cookbook" }}
          secondaryAction={{
            label: "Explore all recipes",
            href: `/explore?q=${encodeURIComponent(q)}`,
          }}
        />
      ) : (
        <CookbookGrid initialRecipes={recipes} />
      )}
    </Container>
  );
}
