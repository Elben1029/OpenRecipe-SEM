import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { getD1Database } from "@/lib/cloudflare";
import { listAdminCategories } from "@/features/admin/service";
import {
  CreateCategoryForm,
  ToggleCategoryButton,
} from "@/features/admin/components/admin-controls";

export default async function AdminCategoriesPage() {
  const categories = await listAdminCategories(getD1Database());

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Taxonomy"
        title="Categories"
        description="Create new categories or archive old ones. Archived categories cannot be newly assigned to recipes."
      />

      <Card>
        <CardHeader>
          <CardTitle>Add category</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateCategoryForm />
        </CardContent>
      </Card>

      <ul className="space-y-3">
        {categories.map((cat) => (
          <li
            key={cat.id}
            className="flex flex-col justify-between gap-4 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-lg font-medium text-foreground">{cat.name}</span>
                <Badge variant="sage">{cat.type}</Badge>
                <Badge variant={cat.isActive === 1 ? "success" : "neutral"}>
                  {cat.isActive === 1 ? "Active" : "Archived"}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                /{cat.slug}
                {cat.description ? ` · ${cat.description}` : ""}
              </p>
            </div>

            <ToggleCategoryButton categoryId={cat.id} isActive={cat.isActive === 1} />
          </li>
        ))}
      </ul>
    </div>
  );
}
