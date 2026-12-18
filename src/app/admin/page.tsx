import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-views";
import { getD1Database } from "@/lib/cloudflare";
import { getAdminOverview } from "@/features/admin/service";

export default async function AdminOverviewPage() {
  const { counts, pendingReports, recentLogs } = await getAdminOverview(getD1Database());

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Moderation"
        title="Admin overview"
        description="Monitor community health, review pending reports, and inspect moderation audit history."
        actions={
          <Button asChild>
            <Link href="/admin/reports">View reports ({counts.pendingReports})</Link>
          </Button>
        }
      />

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5">
          <dt className="text-xs font-medium text-muted-foreground">Published recipes</dt>
          <dd className="mt-2 font-serif text-3xl font-medium text-primary">
            {counts.publishedRecipes}
          </dd>
        </Card>
        <Card className="p-5">
          <dt className="text-xs font-medium text-muted-foreground">Active members</dt>
          <dd className="mt-2 font-serif text-3xl font-medium text-primary">
            {counts.activeMembers}
          </dd>
        </Card>
        <Card className="p-5">
          <dt className="text-xs font-medium text-muted-foreground">Pending reports</dt>
          <dd className="mt-2 font-serif text-3xl font-medium text-accent">
            {counts.pendingReports}
          </dd>
        </Card>
        <Card className="p-5">
          <dt className="text-xs font-medium text-muted-foreground">Hidden recipes</dt>
          <dd className="mt-2 font-serif text-3xl font-medium text-foreground">
            {counts.hiddenRecipes}
          </dd>
        </Card>
      </dl>

      <section aria-labelledby="queue-heading" className="space-y-4">
        <h2 id="queue-heading" className="font-serif text-2xl font-medium text-primary">
          Pending report queue
        </h2>
        {pendingReports.length === 0 ? (
          <EmptyState
            title="No pending reports"
            description="All community reports have been reviewed."
          />
        ) : (
          <ul className="space-y-3">
            {pendingReports.map((rep) => (
              <li
                key={rep.id}
                className="flex flex-col justify-between gap-3 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-lg font-medium text-foreground">
                      {rep.recipeTitle}
                    </span>
                    <Badge variant="warning">{rep.reason}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Reported by @{rep.reporterUsername}
                    {rep.description ? ` — ${rep.description}` : ""}
                  </p>
                </div>
                <Button asChild variant="secondary" size="sm">
                  <Link href="/admin/reports">Review</Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Recent moderation audit log</CardTitle>
        </CardHeader>
        <CardContent>
          {recentLogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No moderation actions recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {recentLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <span className="font-medium text-foreground">{log.action}</span>
                    <span className="text-muted-foreground"> by @{log.adminUsername}</span>
                    <p className="text-xs text-muted-foreground">{log.reason}</p>
                  </div>
                  <Badge variant="neutral">
                    {log.previousStatus ?? "—"} &rarr; {log.newStatus ?? "—"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
