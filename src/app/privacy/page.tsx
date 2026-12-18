import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How OpenRecipe handles Google sign-in data, public profiles, and privacy.",
};

export default function PrivacyPage() {
  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Legal"
        title="Privacy Policy"
        description="We collect only the minimum identity information required to run your OpenRecipe account."
      />
      <div className="space-y-4 text-base leading-relaxed text-foreground/90">
        <p>
          Guests can browse, search, and read all published recipes without signing in. When you
          sign in with Google, OpenRecipe stores your Google account identifier, display name, and
          email address strictly to manage your session and account.
        </p>
        <p>
          Your private email address is never displayed on public contributor profiles or recipe
          pages. Private drafts and saved cookbook bookmarks remain private to your account.
        </p>
      </div>
    </Container>
  );
}
