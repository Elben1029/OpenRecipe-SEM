import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertCircle, Clock, ExternalLink, MapPin, Users, Utensils } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getD1Database } from "@/lib/cloudflare";
import { getCurrentViewer } from "@/lib/permissions";
import { getPublishedRecipeBySlug } from "@/features/discovery/service";
import { ShareRecipeButton } from "@/features/discovery/components/share-recipe-button";
import { isRecipeSavedByUser } from "@/features/cookbook/service";
import { BookmarkButton } from "@/features/cookbook/components/bookmark-button";
import { ReportRecipeDialog } from "@/features/admin/components/report-recipe-dialog";
import { getMemberRating, getRatingSummary } from "@/features/ratings/service";
import { submitRatingAction } from "@/features/ratings/actions";
import { StarRatingInput } from "@/features/ratings/components/star-rating-input";
import type { RatingViewerState } from "@/features/ratings/types";
import { formatDifficultyLabel, formatDurationMinutes, formatServings } from "@/lib/utils";

interface RecipeDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: RecipeDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const recipe = await getPublishedRecipeBySlug(getD1Database(), slug);
  if (!recipe) {
    return { title: "Recipe not found" };
  }
  return {
    title: recipe.title,
    description:
      recipe.description ??
      `Cook ${recipe.title} by ${recipe.author.displayName} — free community recipe on OpenRecipe.`,
    alternates: {
      canonical: `/recipes/${recipe.slug}`,
    },
    openGraph: {
      title: recipe.title,
      description: recipe.description ?? undefined,
      type: "article",
      images: recipe.coverImage
        ? [{ url: recipe.coverImage.url, alt: recipe.coverImage.altText }]
        : undefined,
    },
  };
}

function toIsoDuration(minutes: number | null): string | undefined {
  if (minutes == null || minutes <= 0) return undefined;
  return `PT${Math.round(minutes)}M`;
}

export default async function RecipeDetailPage({ params }: RecipeDetailPageProps) {
  const { slug } = await params;
  const d1 = getD1Database();
  const [recipe, viewer] = await Promise.all([
    getPublishedRecipeBySlug(d1, slug),
    getCurrentViewer(),
  ]);

  if (!recipe) {
    notFound();
  }

  const activeViewer = viewer && viewer.status === "active" ? viewer : null;
  const ratingViewerState: RatingViewerState = activeViewer
    ? "active"
    : viewer
      ? "restricted"
      : "guest";
  const [initialSaved, ratingSummary, memberScore] = await Promise.all([
    activeViewer ? isRecipeSavedByUser(d1, activeViewer.userId, recipe.id) : false,
    getRatingSummary(d1, recipe.id),
    activeViewer ? getMemberRating(d1, activeViewer.userId, recipe.id) : null,
  ]);

  const totalLabel = formatDurationMinutes(recipe.totalMinutes);
  const prepLabel = formatDurationMinutes(recipe.prepTime);
  const cookLabel = formatDurationMinutes(recipe.cookTime);
  const servingsLabel = formatServings(recipe.servings);
  const difficultyLabel = formatDifficultyLabel(recipe.difficulty);

  // Accurate Schema.org Recipe JSON-LD (DISC-07), safely escaped against XSS (SEC-06)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: recipe.title,
    description: recipe.description ?? undefined,
    image: recipe.coverImage ? [recipe.coverImage.url] : undefined,
    author: {
      "@type": "Person",
      name: recipe.author.displayName,
    },
    datePublished: recipe.publishedAt
      ? new Date(recipe.publishedAt * 1000).toISOString()
      : undefined,
    prepTime: toIsoDuration(recipe.prepTime),
    cookTime: toIsoDuration(recipe.cookTime),
    totalTime: toIsoDuration(recipe.totalMinutes),
    recipeYield: servingsLabel ?? undefined,
    recipeCategory: recipe.categories.map((c) => c.name),
    recipeIngredient: recipe.ingredients.map((i) =>
      [i.quantity, i.unit, i.quantityText, i.name, i.notes ? `(${i.notes})` : null]
        .filter((part) => part != null && String(part).length > 0)
        .join(" "),
    ),
    recipeInstructions: recipe.steps.map((s) => ({
      "@type": "HowToStep",
      position: s.stepNumber,
      text: s.instruction,
    })),
  };

  const safeJsonLd = JSON.stringify(jsonLd).replace(/</g, "\\u003c");

  return (
    <Container className="space-y-8 py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd }} />

      {/* Editorial header */}
      <header className="space-y-4">
        {recipe.categories.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {recipe.categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="text-xs font-semibold tracking-[0.12em] text-accent uppercase hover:underline"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        ) : null}

        <h1 className="max-w-3xl font-serif text-[32px] leading-[1.12] font-medium text-primary sm:text-[44px]">
          {recipe.title}
        </h1>

        {recipe.description ? (
          <p className="max-w-2xl text-base text-muted-foreground sm:text-lg">
            {recipe.description}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>
              By{" "}
              <Link
                href={`/users/${recipe.author.username}`}
                className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
              >
                {recipe.author.displayName}
              </Link>
            </span>
            {recipe.origin ? (
              <span className="inline-flex items-center gap-1">
                <MapPin className="size-3.5" aria-hidden="true" />
                {recipe.origin}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <BookmarkButton
              recipeId={recipe.id}
              recipeSlug={recipe.slug}
              initialSaved={initialSaved}
              isAuthenticated={Boolean(activeViewer)}
            />
            <ShareRecipeButton title={recipe.title} slug={recipe.slug} />
            {activeViewer ? (
              <ReportRecipeDialog recipeId={recipe.id} recipeTitle={recipe.title} />
            ) : null}
          </div>
        </div>

        <div className="border-b border-border py-3" data-testid="recipe-rating">
          <StarRatingInput
            recipeId={recipe.id}
            recipeSlug={recipe.slug}
            initialSummary={ratingSummary}
            initialScore={memberScore}
            viewerState={ratingViewerState}
            submitRating={submitRatingAction}
          />
        </div>
      </header>

      {/* Cover photograph */}
      <div className="overflow-hidden rounded-[16px] border border-border bg-secondary">
        {recipe.coverImage ? (
          <img
            src={recipe.coverImage.url}
            alt={recipe.coverImage.altText}
            width={recipe.coverImage.width}
            height={recipe.coverImage.height}
            className="aspect-[16/10] max-h-[520px] w-full object-cover"
          />
        ) : (
          <div className="flex aspect-[16/9] max-h-[380px] w-full flex-col items-center justify-center gap-2 bg-secondary text-primary/70">
            <Utensils className="size-8 text-accent" aria-hidden="true" />
            <span className="text-xs font-medium tracking-[0.08em] uppercase">{recipe.title}</span>
          </div>
        )}
      </div>

      {/* Metadata strip */}
      <dl className="grid grid-cols-2 gap-3 rounded-[14px] border border-border bg-card p-4 sm:grid-cols-4 sm:p-5">
        <div>
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />
            Total time
          </dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">{totalLabel ?? "—"}</dd>
          {prepLabel || cookLabel ? (
            <dd className="text-xs text-muted-foreground">
              {[prepLabel ? `Prep ${prepLabel}` : null, cookLabel ? `Cook ${cookLabel}` : null]
                .filter(Boolean)
                .join(" · ")}
            </dd>
          ) : null}
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Users className="size-3.5" aria-hidden="true" />
            Servings
          </dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">{servingsLabel ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Difficulty</dt>
          <dd className="mt-1">
            {difficultyLabel ? <Badge variant="sage">{difficultyLabel}</Badge> : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Language</dt>
          <dd className="mt-1 text-sm font-semibold text-foreground uppercase">
            {recipe.language}
          </dd>
        </div>
      </dl>

      {/* Mobile jump links (Doc 05 §06 — single-column scroll, no content-hiding tabs) */}
      <nav aria-label="Jump to recipe section" className="flex gap-2 lg:hidden">
        <a
          href="#ingredients"
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-border bg-card px-4 text-sm font-medium text-primary"
        >
          Ingredients ({recipe.ingredients.length})
        </a>
        <a
          href="#instructions"
          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[10px] border border-border bg-card px-4 text-sm font-medium text-primary"
        >
          Instructions ({recipe.steps.length})
        </a>
      </nav>

      {/* Main content: 35% ingredients / 65% instructions on desktop (Doc 05 §06) */}
      <div className="grid gap-8 lg:grid-cols-12 lg:items-start lg:gap-10">
        <section
          id="ingredients"
          aria-labelledby="ingredients-heading"
          className="scroll-mt-24 lg:sticky lg:top-24 lg:col-span-4"
        >
          <Card>
            <CardHeader>
              <CardTitle id="ingredients-heading">Ingredients</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-border/70 text-[15px]">
                {recipe.ingredients.map((item) => {
                  const amount = [item.quantity, item.unit, item.quantityText]
                    .filter((part) => part != null && String(part).length > 0)
                    .join(" ");
                  return (
                    <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                      <span className="font-medium text-foreground">
                        {amount ? `${amount} ` : ""}
                        {item.name}
                      </span>
                      {item.notes ? (
                        <span className="text-muted-foreground">, {item.notes}</span>
                      ) : null}
                      {item.isOptional ? (
                        <Badge variant="neutral" className="ml-2">
                          Optional
                        </Badge>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </section>

        <section
          id="instructions"
          aria-labelledby="instructions-heading"
          className="scroll-mt-24 space-y-6 lg:col-span-8"
        >
          <h2
            id="instructions-heading"
            className="font-serif text-2xl font-medium text-primary sm:text-3xl"
          >
            Instructions
          </h2>

          <ol className="space-y-5">
            {recipe.steps.map((step) => (
              <li
                key={step.id}
                className="flex gap-4 rounded-[14px] border border-border bg-card p-5"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary font-serif text-sm font-semibold text-primary">
                  {step.stepNumber}
                </span>
                <div className="space-y-2">
                  <p className="text-[17px] leading-[1.7] text-foreground">{step.instruction}</p>
                  {step.durationSeconds ? (
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Clock className="size-3.5" aria-hidden="true" />
                      Approx. {formatDurationMinutes(Math.round(step.durationSeconds / 60))}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>

          {/* Optional extra gallery */}
          {recipe.galleryImages.length > 0 ? (
            <div className="space-y-3 pt-4">
              <h3 className="font-serif text-xl font-medium text-primary">More photos</h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {recipe.galleryImages.map((img) => (
                  <img
                    key={img.id}
                    src={img.url}
                    alt={img.altText}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-[12px] border border-border object-cover"
                  />
                ))}
              </div>
            </div>
          ) : null}

          {/* Optional tips, allergen notes, source credit */}
          {recipe.tips ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Contributor tips</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-foreground/90">{recipe.tips}</p>
              </CardContent>
            </Card>
          ) : null}

          {recipe.allergenNotes ? (
            <div className="rounded-[14px] border border-warning/30 bg-warning-surface p-4 text-sm text-warning">
              <p className="flex items-center gap-2 font-semibold">
                <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                Allergen &amp; dietary note
              </p>
              <p className="mt-1">{recipe.allergenNotes}</p>
              <p className="mt-1.5 text-xs opacity-90">
                Dietary and allergen notes are contributor-provided and not independently verified.
              </p>
            </div>
          ) : null}

          {recipe.sourceCredit || recipe.sourceUrl ? (
            <div className="rounded-[14px] border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Attribution: </span>
              <span>{recipe.sourceCredit ?? "Original source"}</span>
              {recipe.sourceUrl ? (
                <a
                  href={recipe.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-2 inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline"
                >
                  Source link
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </Container>
  );
}
