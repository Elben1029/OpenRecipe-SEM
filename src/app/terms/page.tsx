import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for browsing and contributing recipes on OpenRecipe.",
};

export default function TermsPage() {
  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Legal"
        title="Terms of Service"
        description="Basic terms for using and contributing to OpenRecipe."
      />
      <div className="space-y-4 text-base leading-relaxed text-foreground/90">
        <p>
          By publishing a recipe or photograph on OpenRecipe, you confirm that you have the right to
          share it and grant OpenRecipe permission to display it publicly as part of the platform.
        </p>
        <p>
          Recipes, dietary labels, and allergen notes are contributor-provided and not independently
          verified. Always exercise personal judgement regarding food safety and allergies.
          Moderators may hide recipes or restrict accounts that violate community guidelines.
        </p>
      </div>
    </Container>
  );
}
