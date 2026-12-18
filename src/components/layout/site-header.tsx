"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, Plus, Search, User } from "lucide-react";
import { Container } from "./container";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface NavViewer {
  displayName: string;
  username: string;
  role: "member" | "admin";
}

interface SiteHeaderProps {
  viewer?: NavViewer | null;
}

const DESKTOP_LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/categories", label: "Categories" },
] as const;

export function SiteHeader({ viewer = null }: SiteHeaderProps) {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-[4px]">
      <Container className="flex h-16 items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-4 lg:gap-8">
          <Link
            href="/"
            className="font-serif text-xl font-semibold tracking-tight text-primary transition-opacity hover:opacity-90 sm:text-2xl"
          >
            OpenRecipe
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {DESKTOP_LINKS.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-[10px] px-3 text-sm font-medium transition-colors",
                    active
                      ? "bg-secondary/70 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <form
          action="/explore"
          method="get"
          role="search"
          className="hidden max-w-xs flex-1 items-center lg:flex"
        >
          <label htmlFor="header-recipe-search" className="sr-only">
            Search recipes
          </label>
          <div className="relative w-full">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="header-recipe-search"
              name="q"
              type="search"
              placeholder="Search recipes or ingredients..."
              className="h-10 w-full rounded-full border border-border bg-card pr-4 pl-9 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-primary"
            />
          </div>
        </form>

        <div className="flex items-center gap-2">
          {viewer ? (
            <>
              {viewer.role === "admin" ? (
                <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
                  <Link href="/admin">Admin</Link>
                </Button>
              ) : null}
              <Button asChild variant="ghost" size="icon" className="hidden md:inline-flex">
                <Link href="/cookbook" aria-label="My Cookbook" title="My Cookbook">
                  <Bookmark className="size-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="sm" className="hidden md:inline-flex">
                <Link href="/create-recipe">
                  <Plus className="size-4" aria-hidden="true" />
                  Share recipe
                </Link>
              </Button>
              <Button asChild variant="secondary" size="sm">
                <Link href="/my-recipes">
                  <User className="size-4" aria-hidden="true" />
                  <span className="max-w-[110px] truncate">{viewer.displayName}</span>
                </Link>
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/explore"
                className="inline-flex min-h-11 items-center rounded-[10px] px-3 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden"
              >
                Explore
              </Link>
              <Button asChild variant="secondary" size="sm">
                <Link href="/login">Sign in</Link>
              </Button>
            </>
          )}
        </div>
      </Container>
    </header>
  );
}
