import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { getD1Database } from "@/lib/cloudflare";
import { getCurrentViewer } from "@/lib/permissions";
import { listAdminUsers } from "@/features/admin/service";
import { UserModerationButtons } from "@/features/admin/components/admin-controls";

export default async function AdminUsersPage() {
  const [viewer, users] = await Promise.all([getCurrentViewer(), listAdminUsers(getD1Database())]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Moderation"
        title="Users"
        description="Manage member account status. Suspending an account immediately revokes active sessions."
      />

      <ul className="space-y-3">
        {users.map((u) => (
          <li
            key={u.userId}
            className="flex flex-col justify-between gap-4 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/users/${u.username}`}
                  className="font-serif text-lg font-medium text-primary hover:underline"
                >
                  {u.displayName}
                </Link>
                <Badge variant={u.role === "admin" ? "sage" : "neutral"}>{u.role}</Badge>
                <Badge variant={u.status === "active" ? "success" : "destructive"}>
                  {u.status}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground">@{u.username}</p>
            </div>

            <UserModerationButtons
              userId={u.userId}
              username={u.username}
              status={u.status}
              isSelf={viewer?.userId === u.userId}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
