import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PermissionDeniedState } from "@/components/shared/state-views";
import { getCurrentViewer } from "@/lib/permissions";

export const metadata: Metadata = {
  title: {
    default: "Administration",
    template: "%s | Admin | OpenRecipe",
  },
  robots: { index: false, follow: false },
};

const ADMIN_NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/recipes", label: "Recipes" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/categories", label: "Categories" },
] as const;

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const viewer = await getCurrentViewer();
  if (!viewer) {
    redirect("/login?returnTo=/admin");
  }
  if (viewer.status !== "active" || viewer.role !== "admin") {
    return (
      <Container size="narrow" className="py-16">
        <PermissionDeniedState
          title="Administrator access required"
          description="You do not have permission to view moderation and administration tools."
          showSignIn={false}
          returnHref="/"
        />
      </Container>
    );
  }

  return (
    <Container className="space-y-8 py-8 sm:py-12">
      <nav
        aria-label="Administration navigation"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-4"
      >
        {ADMIN_NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary/60 hover:text-primary"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      {children}
    </Container>
  );
}
