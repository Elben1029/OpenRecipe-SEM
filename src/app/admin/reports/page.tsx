import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-views";
import { getD1Database } from "@/lib/cloudflare";
import { listAdminReports } from "@/features/admin/service";
import { ReportRowActions } from "@/features/admin/components/admin-controls";

export default async function AdminReportsPage() {
  const reports = await listAdminReports(getD1Database());

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Moderation"
        title="Reports"
        description="Review member reports, hide violating recipes, or dismiss invalid reports with an audit note."
      />

      {reports.length === 0 ? (
        <EmptyState
          title="No reports found"
          description="No content reports have been submitted."
        />
      ) : (
        <ul className="space-y-3">
          {reports.map((rep) => (
            <li
              key={rep.id}
              className="flex flex-col justify-between gap-4 rounded-[14px] border border-border bg-card p-5 lg:flex-row lg:items-center"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/recipes/${rep.recipeSlug}`}
                    className="font-serif text-lg font-medium text-primary hover:underline"
                  >
                    {rep.recipeTitle}
                  </Link>
                  <Badge variant={rep.status === "pending" ? "warning" : "neutral"}>
                    {rep.status}
                  </Badge>
                  <Badge variant="terracotta">{rep.reason}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Reported by @{rep.reporterUsername} &middot; Recipe status: {rep.recipeStatus}
                </p>
                {rep.description ? (
                  <p className="text-sm text-foreground/90">{rep.description}</p>
                ) : null}
                {rep.resolution ? (
                  <p className="text-xs text-muted-foreground">Resolution: {rep.resolution}</p>
                ) : null}
              </div>

              {rep.status === "pending" || rep.status === "reviewing" ? (
                <ReportRowActions
                  reportId={rep.id}
                  recipeId={rep.recipeId}
                  recipeTitle={rep.recipeTitle}
                  recipeStatus={rep.recipeStatus}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
