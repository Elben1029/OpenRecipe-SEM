import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  describeRatingSummary,
  filledStars,
  formatRatingAverage,
  formatRatingCount,
} from "@/features/ratings/format";
import type { RatingSummary as RatingSummaryData } from "@/features/ratings/types";

interface RatingSummaryProps {
  summary: RatingSummaryData;
  className?: string;
}

function StarIcon({ fill }: { fill: "full" | "half" | "empty" }) {
  return (
    <span className="relative inline-flex size-4">
      <Star className="size-4 text-accent/35" aria-hidden="true" />
      {fill !== "empty" ? (
        <span
          className={cn(
            "absolute inset-y-0 left-0 overflow-hidden",
            fill === "half" ? "w-1/2" : "w-full",
          )}
        >
          <Star className="size-4 fill-current text-accent" aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}

/** Read-only average and vote count. Safe to render on the server. */
export function RatingSummary({ summary, className }: RatingSummaryProps) {
  const average = formatRatingAverage(summary.average);
  const count = formatRatingCount(summary.count);
  const filled = filledStars(summary.average);

  return (
    <div
      className={cn("inline-flex items-center gap-2 text-sm", className)}
      data-testid="rating-summary"
    >
      <span role="img" aria-label={describeRatingSummary(summary)} className="inline-flex gap-0.5">
        {[1, 2, 3, 4, 5].map((position) => (
          <StarIcon
            key={position}
            fill={filled >= position ? "full" : filled >= position - 0.5 ? "half" : "empty"}
          />
        ))}
      </span>
      {average && count ? (
        <span aria-hidden="true" className="text-muted-foreground">
          <span className="font-semibold text-foreground">{average}</span> · {count}
        </span>
      ) : (
        <span aria-hidden="true" className="text-muted-foreground">
          No ratings yet
        </span>
      )}
    </div>
  );
}
