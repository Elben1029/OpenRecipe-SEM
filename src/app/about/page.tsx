import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/shared/page-header";

export const metadata: Metadata = {
  title: "About OpenRecipe",
  description:
    "Learn about OpenRecipe's mission to keep community recipes free, practical, and preserved.",
};

export default function AboutPage() {
  return (
    <Container size="narrow" className="space-y-8 py-10 sm:py-14">
      <PageHeader
        eyebrow="About"
        title="Good food is meant to be shared."
        description="OpenRecipe is a free, community-driven recipe platform built to make everyday cooking easier and preserve family and regional dishes."
      />
      <div className="space-y-4 text-base leading-relaxed text-foreground/90">
        <p>
          Too many practical recipes are buried inside long social feeds, videos, or scattered
          notes. OpenRecipe keeps ingredients and instructions front and centre, freely readable
          without an account or paywall.
        </p>
        <p>
          Whether you are cooking a quick student meal or documenting a traditional dish passed down
          through your family, OpenRecipe gives every home cook a calm, accessible place to
          discover, share, cook, and preserve recipes.
        </p>
      </div>
    </Container>
  );
}
