import { Container } from "@/components/layout/container";
import { EmptyState } from "@/components/shared/state-views";

export default function NotFound() {
  return (
    <Container className="py-16">
      <EmptyState
        title="Page not found"
        description="The recipe or page you are looking for may have been moved, unpublished, or removed."
        primaryAction={{ label: "Explore recipes", href: "/explore" }}
        secondaryAction={{ label: "Return home", href: "/" }}
      />
    </Container>
  );
}
