"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, Lock, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface StateAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

function StateActionButton({
  action,
  variant = "primary",
}: {
  action: StateAction;
  variant?: "primary" | "secondary";
}) {
  if (action.href) {
    return (
      <Button asChild variant={variant}>
        <Link href={action.href}>{action.label}</Link>
      </Button>
    );
  }
  return (
    <Button type="button" variant={variant} onClick={action.onClick}>
      {action.label}
    </Button>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  primaryAction,
  secondaryAction,
  className,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  primaryAction?: StateAction;
  secondaryAction?: StateAction;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[16px] border border-dashed border-border bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-primary">
        {icon ?? <BookOpen className="size-5" aria-hidden="true" />}
      </div>
      <h2 className="mt-4 font-serif text-xl font-medium text-primary">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {primaryAction || secondaryAction ? (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {primaryAction ? <StateActionButton action={primaryAction} variant="primary" /> : null}
          {secondaryAction ? (
            <StateActionButton action={secondaryAction} variant="secondary" />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description = "We could not load this content right now. Please try again.",
  onRetry,
  className,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center justify-center rounded-[16px] border border-destructive/25 bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive-surface text-destructive">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-serif text-xl font-medium text-foreground">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      {onRetry ? (
        <div className="mt-6">
          <Button type="button" variant="secondary" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden="true" />
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function PermissionDeniedState({
  title = "Sign in required",
  description = "You need permission to view or perform this action.",
  signInHref = "/login",
  returnHref = "/",
  showSignIn = true,
  className,
}: {
  title?: string;
  description?: string;
  signInHref?: string;
  returnHref?: string;
  showSignIn?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-[16px] border border-border bg-card px-6 py-12 text-center",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-primary">
        <Lock className="size-5" aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-serif text-xl font-medium text-primary">{title}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{description}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {showSignIn ? (
          <Button asChild>
            <Link href={signInHref}>Continue with Google</Link>
          </Button>
        ) : null}
        <Button asChild variant="secondary">
          <Link href={returnHref}>Return home</Link>
        </Button>
      </div>
    </div>
  );
}

export function OfflineBanner({ onRetry }: { onRetry?: () => void }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-warning/30 bg-warning-surface px-4 py-3 text-sm text-warning"
    >
      <div className="flex items-center gap-2.5">
        <WifiOff className="size-4 shrink-0" aria-hidden="true" />
        <span>Connection looks slow or offline. Changes have not been published yet.</span>
      </div>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
