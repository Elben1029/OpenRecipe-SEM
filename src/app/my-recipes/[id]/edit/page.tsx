import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionDeniedState } from "@/components/shared/state-views";
import { getDb } from "@/db";
import { getCurrentViewer } from "@/lib/permissions";
import { getOwnedRecipeForEdit, listActiveCategories } from "@/features/recipes/service";
import { RecipeEditorForm } from "@/features/recipes/components/recipe-editor-form";

export const metadata: Metadata = {
  title: "Edit recipe",
  robots: { index: false, follow: false },
};

interface EditRecipePageProps {
  params: Promise<{ id: string }>;
}

export default async function EditRecipePage({ params }: EditRecipePageProps) {
  const { id } = await params;
  const viewer = await getCurrentViewer();
  if (!viewer) {
    redirect(`/login?returnTo=${encodeURIComponent(`/my-recipes/${id}/edit`)}`);
  }
  if (viewer.status !== "active") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Account restricted"
          description="Your account is currently suspended and cannot edit recipes."
          showSignIn={false}
        />
      </Container>
    );
  }

  const db = getDb();
  const [recipe, categories] = await Promise.all([
    getOwnedRecipeForEdit(db, viewer, id),
    listActiveCategories(db),
  ]);

  if (!recipe) {
    notFound();
  }

  if (recipe.status === "hidden") {
    return (
      <Container size="narrow" className="py-12">
        <PermissionDeniedState
          title="Recipe hidden by moderator"
          description="This recipe was hidden during moderation review and cannot be edited or republished until restored by an administrator."
          showSignIn={false}
          returnHref="/my-recipes"
        />
      </Container>
    );
  }

  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow={recipe.status === "published" ? "Edit published recipe" : "Edit draft"}
        title={recipe.title}
        description="Update ingredients, instructions, or metadata. Changes are validated atomically."
      />
      <RecipeEditorForm categories={categories} initialRecipe={recipe} />
    </Container>
  );
}
