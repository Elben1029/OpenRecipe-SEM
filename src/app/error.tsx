"use client";

import { Container } from "@/components/layout/container";
import { ErrorState } from "@/components/shared/state-views";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Container className="py-16">
      <ErrorState
        title="We hit a snag loading this page"
        description="Please try again. If the problem continues, return to the homepage and try another recipe."
        onRetry={reset}
      />
    </Container>
  );
}
