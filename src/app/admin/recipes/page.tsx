import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-views";
import { getD1Database } from "@/lib/cloudflare";
import { listAdminRecipes } from "@/features/admin/service";
import { RecipeModerationButtons } from "@/features/admin/components/admin-controls";

export default async function AdminRecipesPage() {
  const recipes = await listAdminRecipes(getD1Database());

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Moderation"
        title="Recipes"
        description="Hide or restore recipes without altering contributor content. Every status change is logged."
      />

      {recipes.length === 0 ? (
        <EmptyState title="No recipes yet" description="No recipes exist in the database." />
      ) : (
        <ul className="space-y-3">
          {recipes.map((recipe) => (
            <li
              key={recipe.id}
              className="flex flex-col justify-between gap-4 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {recipe.status === "published" ? (
                    <Link
                      href={`/recipes/${recipe.slug}`}
                      className="font-serif text-lg font-medium text-primary hover:underline"
                    >
                      {recipe.title}
                    </Link>
                  ) : (
                    <span className="font-serif text-lg font-medium text-foreground">
                      {recipe.title}
                    </span>
                  )}
                  <Badge
                    variant={
                      recipe.status === "published"
                        ? "success"
                        : recipe.status === "hidden"
                          ? "warning"
                          : "neutral"
                    }
                  >
                    {recipe.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  By {recipe.authorDisplayName} (@{recipe.authorUsername})
                </p>
              </div>

              <RecipeModerationButtons
                recipeId={recipe.id}
                recipeTitle={recipe.title}
                status={recipe.status}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
