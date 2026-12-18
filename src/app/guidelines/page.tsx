import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "Community Guidelines",
  description: "Standards for sharing safe, original, and respectful recipes on OpenRecipe.",
};

export default function GuidelinesPage() {
  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="Community"
        title="Contributor Guidelines"
        description="Practical expectations that keep OpenRecipe trustworthy and welcoming for every cook."
      />
      <ul className="list-disc space-y-3 pl-5 text-base leading-relaxed text-foreground/90">
        <li>Share original recipes or clearly credit the source when adapting an existing dish.</li>
        <li>Upload only photographs that you own or have permission to share.</li>
        <li>
          Write clear, safe cooking instructions and include accurate allergen notes where helpful.
        </li>
        <li>Do not post spam, promotional links, harmful instructions, or abusive content.</li>
        <li>Use the report action if you spot unsafe instructions, copyright issues, or spam.</li>
      </ul>
    </Container>
  );
}
