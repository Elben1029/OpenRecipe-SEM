import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { UtensilsCrossed } from "lucide-react";
import { Container } from "@/components/layout/container";
import { isGoogleAuthConfigured } from "@/lib/auth";
import { getCurrentViewer } from "@/lib/permissions";
import { sanitizeReturnTo } from "@/lib/redirects";
import { GoogleSignInButton } from "@/features/profiles/components/google-sign-in-button";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in with Google to share recipes and save favourites to your cookbook.",
  robots: { index: false, follow: false },
};

interface LoginPageProps {
  searchParams: Promise<{
    returnTo?: string;
    error?: string;
    reason?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const safeReturnTo = sanitizeReturnTo(params.returnTo, "/");

  const viewer = await getCurrentViewer();
  if (viewer && viewer.status === "active") {
    redirect(safeReturnTo);
  }

  const googleConfigured = isGoogleAuthConfigured();
  const errorMessage =
    params.error === "oauth_failed" || params.error
      ? "Google sign-in was cancelled or could not be completed. You can try again below."
      : params.reason === "suspended"
        ? "This account is currently restricted from member actions."
        : null;

  return (
    <Container className="py-10 sm:py-16">
      <div className="mx-auto grid max-w-4xl items-stretch gap-8 lg:grid-cols-12">
        {/* Desktop editorial kitchen visual frame (hidden on mobile per Doc 05 §09) */}
        <div className="hidden flex-col justify-between rounded-[16px] border border-border bg-secondary p-8 lg:col-span-5 lg:flex">
          <p className="text-xs font-semibold tracking-[0.14em] text-accent uppercase">
            Community Kitchen
          </p>
          <div className="my-8 flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-primary/20 bg-background/85">
              <UtensilsCrossed className="size-9 text-accent" aria-hidden="true" />
            </div>
            <p className="mt-4 font-serif text-lg font-medium text-primary">
              Good food is meant to be shared.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Browse every public recipe freely — sign in only when you want to contribute or save
              favourites.
            </p>
          </div>
          <p className="text-xs text-muted-foreground">
            Discover &middot; Share &middot; Cook &middot; Preserve
          </p>
        </div>

        {/* Sign-in panel */}
        <section
          aria-labelledby="login-heading"
          className="flex flex-col justify-center rounded-[16px] border border-border bg-card p-6 sm:p-10 lg:col-span-7"
        >
          <div className="space-y-3">
            <h1
              id="login-heading"
              className="font-serif text-[32px] leading-tight font-medium text-primary sm:text-[40px]"
            >
              Welcome to our kitchen.
            </h1>
            <p className="text-base text-muted-foreground">
              Save favourites to your personal cookbook and share your own recipes with the
              community.
            </p>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-6 rounded-[10px] border border-destructive/30 bg-destructive-surface px-4 py-3 text-sm text-destructive"
            >
              {errorMessage}
            </div>
          ) : null}

          {!googleConfigured ? (
            <div
              role="status"
              className="mt-6 rounded-[10px] border border-warning/30 bg-warning-surface px-4 py-3 text-sm text-warning"
            >
              Google OAuth credentials are not configured in this environment yet. Add{" "}
              <code className="font-mono text-xs">BETTER_AUTH_SECRET</code>,{" "}
              <code className="font-mono text-xs">GOOGLE_CLIENT_ID</code>, and{" "}
              <code className="font-mono text-xs">GOOGLE_CLIENT_SECRET</code> in{" "}
              <code className="font-mono text-xs">.dev.vars</code> to test Google sign-in locally.
            </div>
          ) : null}

          <div className="mt-8">
            <GoogleSignInButton callbackURL={safeReturnTo} disabled={!googleConfigured} />
          </div>

          <p className="mt-5 text-xs text-muted-foreground">
            By continuing, you agree to the{" "}
            <Link href="/terms" className="text-primary underline underline-offset-4">
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="text-primary underline underline-offset-4">
              Privacy Policy
            </Link>
            .
          </p>

          <div className="mt-6 border-t border-border pt-5">
            <Link
              href={safeReturnTo === "/settings/profile" ? "/" : safeReturnTo}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Continue as guest
            </Link>
          </div>
        </section>
      </div>
    </Container>
  );
}
