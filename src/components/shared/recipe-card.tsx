import Link from "next/link";
import { Bookmark, Clock, Utensils } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatDifficultyLabel, formatDurationMinutes, formatServings } from "@/lib/utils";

export interface RecipeCardItem {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  imageUrl?: string | null;
  imageAlt?: string | null;
  totalMinutes?: number | null;
  difficulty?: "easy" | "medium" | "hard" | null;
  servings?: number | null;
  contributorName?: string | null;
  categoryLabel?: string | null;
}

export interface RecipeCardProps {
  recipe: RecipeCardItem;
  showDescription?: boolean;
  isSaved?: boolean;
  onToggleSave?: (recipeId: string) => void;
  className?: string;
}

export function RecipeCard({
  recipe,
  showDescription = false,
  isSaved = false,
  onToggleSave,
  className,
}: RecipeCardProps) {
  const durationLabel = formatDurationMinutes(recipe.totalMinutes);
  const difficultyLabel = formatDifficultyLabel(recipe.difficulty);
  const servingsLabel = formatServings(recipe.servings);

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[16px] border border-border bg-card transition-colors hover:border-primary/40",
        className,
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary">
        <Link href={`/recipes/${recipe.slug}`} className="block h-full w-full">
          {recipe.imageUrl ? (
            <img
              src={recipe.imageUrl}
              alt={recipe.imageAlt || recipe.title}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-secondary p-4 text-primary/70">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-primary/20 bg-background/70">
                <Utensils className="size-6 text-accent" aria-hidden="true" />
              </div>
              <span className="text-[11px] font-medium tracking-[0.08em] uppercase">
                {recipe.categoryLabel ?? "Community Recipe"}
              </span>
            </div>
          )}
        </Link>

        {onToggleSave ? (
          <button
            type="button"
            onClick={() => onToggleSave(recipe.id)}
            aria-label={isSaved ? `Remove ${recipe.title} from cookbook` : `Save ${recipe.title}`}
            aria-pressed={isSaved}
            className={cn(
              "absolute top-2.5 right-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card/95 text-foreground shadow-xs transition-colors hover:bg-card",
              isSaved && "border-primary bg-primary text-white hover:bg-primary-hover",
            )}
          >
            <Bookmark className={cn("size-4", isSaved && "fill-current")} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {recipe.categoryLabel ? (
          <p className="text-[11px] font-semibold tracking-[0.08em] text-accent uppercase">
            {recipe.categoryLabel}
          </p>
        ) : null}

        <h3 className="font-serif text-lg leading-snug font-medium text-foreground sm:text-xl">
          <Link
            href={`/recipes/${recipe.slug}`}
            className="transition-colors hover:text-primary focus-visible:rounded-[4px]"
          >
            {recipe.title}
          </Link>
        </h3>

        {showDescription && recipe.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{recipe.description}</p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground">
          {durationLabel ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              {durationLabel}
            </span>
          ) : null}
          {difficultyLabel ? <Badge variant="neutral">{difficultyLabel}</Badge> : null}
          {servingsLabel ? <span>&middot; {servingsLabel}</span> : null}
        </div>

        {recipe.contributorName ? (
          <p className="text-xs text-muted-foreground">By {recipe.contributorName}</p>
        ) : null}
      </div>
    </article>
  );
}

export function RecipeCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col overflow-hidden rounded-[16px] border border-border bg-card"
    >
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-3 p-4">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-6 w-4/5" />
        <div className="flex items-center gap-2 pt-1">
          <Skeleton className="h-5 w-14 rounded-full" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      </div>
    </div>
  );
}
