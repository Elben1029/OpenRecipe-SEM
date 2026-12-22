"use client";

import { useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { RatingSummary } from "@/features/ratings/components/rating-summary";
import { settleRatingSubmission } from "@/features/ratings/submit";
import {
  RATING_SCORES,
  type RatingScore,
  type RatingSummary as RatingSummaryData,
  type RatingViewerState,
  type SubmitRating,
} from "@/features/ratings/types";

interface StarRatingInputProps {
  recipeId: string;
  recipeSlug: string;
  initialSummary: RatingSummaryData;
  initialScore: RatingScore | null;
  viewerState: RatingViewerState;
  /** Server action from Activity 2 (CR-OR-001), passed in by the recipe page. */
  submitRating: SubmitRating;
}

/**
 * Average display plus the member's own score.
 *
 * Follows the BookmarkButton pattern recovered in Task 2: the member's chosen stars change at
 * once and are restored if the save fails. The average and count change only from the server's
 * reply, so a failed save never shows a false summary.
 *
 * The radios stay enabled while a save is in flight: disabling them would move keyboard focus off
 * the star the member just chose. Extra selections are ignored until the save settles instead.
 */
export function StarRatingInput({
  recipeId,
  recipeSlug,
  initialSummary,
  initialScore,
  viewerState,
  submitRating,
}: StarRatingInputProps) {
  const { toast } = useToast();
  const groupName = useId();
  const [summary, setSummary] = useState(initialSummary);
  const [score, setScore] = useState<RatingScore | null>(initialScore);
  const [isPending, startTransition] = useTransition();
  const savingRef = useRef(false);

  if (viewerState !== "active") {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <RatingSummary summary={summary} />
        {viewerState === "guest" ? (
          <Link
            href={`/login?returnTo=${encodeURIComponent(`/recipes/${recipeSlug}`)}`}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Sign in to rate
          </Link>
        ) : null}
      </div>
    );
  }

  function handleSelect(next: RatingScore) {
    if (next === score || savingRef.current) return;
    const previous = score;
    savingRef.current = true;
    setScore(next);

    startTransition(async () => {
      const result = await settleRatingSubmission(submitRating, recipeId, next, recipeSlug);
      savingRef.current = false;
      if (!result.ok) {
        setScore(previous);
        toast({
          title: "Could not save your rating",
          description: result.message,
          variant: "error",
        });
        return;
      }
      setScore(result.score);
      setSummary(result.summary);
      toast({
        title: previous == null ? "Rating saved" : "Rating updated",
        variant: "success",
      });
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <RatingSummary summary={summary} />
      <fieldset className="flex items-center gap-2" aria-busy={isPending}>
        <legend className="sr-only">Your rating</legend>
        <span aria-hidden="true" className="text-xs font-medium text-muted-foreground">
          Your rating
        </span>
        <div className="flex">
          {RATING_SCORES.map((value) => {
            const selected = score != null && value <= score;
            const id = `${groupName}-${value}`;
            return (
              <span key={value}>
                <input
                  id={id}
                  type="radio"
                  name={groupName}
                  value={value}
                  checked={score === value}
                  onChange={() => handleSelect(value)}
                  aria-disabled={isPending || undefined}
                  className="peer sr-only"
                />
                <label
                  htmlFor={id}
                  className={cn(
                    "inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-[8px] text-accent/45 transition-colors hover:text-accent",
                    "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary",
                    selected && "text-accent",
                  )}
                >
                  <Star className={cn("size-5", selected && "fill-current")} aria-hidden="true" />
                  <span className="sr-only">{value === 1 ? "1 star" : `${value} stars`}</span>
                </label>
              </span>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}
