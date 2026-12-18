import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState, PermissionDeniedState } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { getCurrentViewer } from "@/lib/permissions";
import { listMyRecipes } from "@/features/recipes/service";
import { MyRecipesList } from "@/features/recipes/components/my-recipes-list";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "My Recipes",
  robots: { index: false, follow: false },
};

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "published", label: "Published" },
  { key: "draft", label: "Drafts" },
  { key: "hidden", label: "Hidden" },
] as const;

type TabKey = (typeof STATUS_TABS)[number]["key"];

interface MyRecipesPageProps {
  searchParams: Promise<{ status?: string }>;
}

export default async function MyRecipesPage({ searchParams }: MyRecipesPageProps) {
  const viewer = await getCurrentViewer();
  if (!viewer) {
    redirect("/login?returnTo=/my-recipes");
  }
  if (viewer.status !== "active") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Account restricted"
          description="Your account is currently suspended and cannot manage recipes."
          showSignIn={false}
        />
      </Container>
    );
  }

  const params = await searchParams;
  const activeTab: TabKey = STATUS_TABS.some((t) => t.key === params.status)
    ? (params.status as TabKey)
    : "all";

  const recipes = await listMyRecipes(getDb(), viewer, activeTab);

  return (
    <Container className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Private workspace"
        title="My Recipes"
        description="Manage your private drafts, published contributions, and moderated items."
        actions={
          <Button asChild>
            <Link href="/create-recipe">
              <Plus className="size-4" aria-hidden="true" />
              New recipe
            </Link>
          </Button>
        }
      />

      <nav aria-label="Filter recipes by status" className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const isSelected = activeTab === tab.key;
          const href = tab.key === "all" ? "/my-recipes" : `/my-recipes?status=${tab.key}`;
          return (
            <Link
              key={tab.key}
              href={href}
              aria-current={isSelected ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 items-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                isSelected
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      {recipes.length === 0 ? (
        <EmptyState
          title={activeTab === "all" ? "No recipes yet" : `No ${activeTab} recipes`}
          description={
            activeTab === "all"
              ? "Start your first recipe draft and share a favourite dish with the community."
              : "Nothing matches this status filter right now."
          }
          primaryAction={{ label: "Create a recipe", href: "/create-recipe" }}
          secondaryAction={
            activeTab !== "all" ? { label: "View all recipes", href: "/my-recipes" } : undefined
          }
        />
      ) : (
        <MyRecipesList recipes={recipes} />
      )}
    </Container>
  );
}
