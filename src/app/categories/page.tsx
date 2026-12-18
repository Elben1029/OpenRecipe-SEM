import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-views";
import { getD1Database } from "@/lib/cloudflare";
import type { CategoryType } from "@/db/schema";
import { listPublicCategoriesWithCounts } from "@/features/discovery/service";

export const metadata: Metadata = {
  title: "Categories",
  description: "Browse OpenRecipe dishes by meal type, cuisine, dietary preference, and occasion.",
};

const TYPE_LABELS: Record<CategoryType, string> = {
  meal: "Meals",
  cuisine: "Cuisines & Regions",
  diet: "Dietary",
  occasion: "Occasions",
  tag: "Collections & Tags",
};

export default async function CategoriesPage() {
  const categories = await listPublicCategoriesWithCounts(getD1Database());

  const grouped = new Map<CategoryType, typeof categories>();
  for (const cat of categories) {
    const list = grouped.get(cat.type) ?? [];
    list.push(cat);
    grouped.set(cat.type, list);
  }

  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <PageHeader
        eyebrow="Browse"
        title="Recipe categories"
        description="Explore dishes organised by meal, regional cuisine, dietary style, and everyday cooking."
      />

      {categories.length === 0 ? (
        <EmptyState
          title="No categories available yet"
          description="Categories will appear here once configured."
          primaryAction={{ label: "Explore recipes", href: "/explore" }}
        />
      ) : (
        <div className="space-y-10">
          {(["meal", "cuisine", "diet", "occasion", "tag"] as CategoryType[]).map((type) => {
            const list = grouped.get(type);
            if (!list || list.length === 0) return null;
            return (
              <section key={type} aria-labelledby={`cat-group-${type}`} className="space-y-4">
                <h2
                  id={`cat-group-${type}`}
                  className="font-serif text-2xl font-medium text-primary"
                >
                  {TYPE_LABELS[type]}
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/categories/${cat.slug}`}
                      className="group flex flex-col justify-between rounded-[14px] border border-border bg-card p-5 transition-colors hover:border-primary/40"
                    >
                      <div className="space-y-1.5">
                        <h3 className="font-serif text-xl font-medium text-foreground group-hover:text-primary">
                          {cat.name}
                        </h3>
                        {cat.description ? (
                          <p className="text-sm text-muted-foreground">{cat.description}</p>
                        ) : null}
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs font-medium text-primary">
                        <span>
                          {cat.recipeCount} {cat.recipeCount === 1 ? "recipe" : "recipes"}
                        </span>
                        <ArrowRight
                          className="size-4 transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </Container>
  );
}
