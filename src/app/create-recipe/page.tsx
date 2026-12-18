import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionDeniedState } from "@/components/shared/state-views";
import { getDb } from "@/db";
import { getCurrentViewer } from "@/lib/permissions";
import { listActiveCategories } from "@/features/recipes/service";
import { RecipeEditorForm } from "@/features/recipes/components/recipe-editor-form";

export const metadata: Metadata = {
  title: "Share a recipe",
  robots: { index: false, follow: false },
};

export default async function CreateRecipePage() {
  const viewer = await getCurrentViewer();
  if (!viewer) {
    redirect("/login?returnTo=/create-recipe");
  }
  if (viewer.status !== "active") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Account restricted"
          description="Your account is currently suspended and cannot create or publish recipes."
          showSignIn={false}
        />
      </Container>
    );
  }

  const categories = await listActiveCategories(getDb());

  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Contribute"
        title="Share your recipe"
        description="Save a private draft anytime, preview your instructions, and publish when ready."
      />
      <RecipeEditorForm categories={categories} />
    </Container>
  );
}
