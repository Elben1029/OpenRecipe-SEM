import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Calendar, ChefHat } from "lucide-react";
import { Container } from "@/components/layout/container";
import { RecipeCard } from "@/components/shared/recipe-card";
import { EmptyState } from "@/components/shared/state-views";
import { getDb } from "@/db";
import { getPublicContributorProfile } from "@/features/profiles/service";
import { getAvatarUrl } from "@/lib/media-validation";

interface ContributorProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({ params }: ContributorProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  const profile = await getPublicContributorProfile(getDb(), username);
  if (!profile) {
    return { title: "Contributor not found" };
  }
  return {
    title: `${profile.displayName} (@${profile.username})`,
    description:
      profile.bio ?? `Discover published recipes shared by ${profile.displayName} on OpenRecipe.`,
  };
}

function formatJoinDate(unixSeconds: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(unixSeconds * 1000));
}

export default async function ContributorProfilePage({ params }: ContributorProfilePageProps) {
  const { username } = await params;
  const profile = await getPublicContributorProfile(getDb(), username);

  if (!profile) {
    notFound();
  }

  const initials = profile.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const recipeCount = profile.publishedRecipes.length;

  return (
    <Container className="space-y-10 py-10 sm:py-14">
      <section
        aria-labelledby="contributor-heading"
        className="flex flex-col gap-6 border-b border-border pb-8 sm:flex-row sm:items-start"
      >
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary font-serif text-2xl font-medium text-primary">
          {profile.avatarKey ? (
            <img
              src={getAvatarUrl(profile.avatarKey)}
              alt={profile.displayName}
              className="h-full w-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{initials || "OR"}</span>
          )}
        </div>

        <div className="space-y-2">
          <h1
            id="contributor-heading"
            className="font-serif text-[32px] leading-tight font-medium text-primary sm:text-[40px]"
          >
            {profile.displayName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span>@{profile.username}</span>
            <span className="inline-flex items-center gap-1.5">
              <ChefHat className="size-4" aria-hidden="true" />
              {recipeCount} {recipeCount === 1 ? "recipe shared" : "recipes shared"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="size-4" aria-hidden="true" />
              Joined {formatJoinDate(profile.createdAt)}
            </span>
          </div>
          {profile.bio ? (
            <p className="max-w-2xl pt-2 text-base text-foreground/90">{profile.bio}</p>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="published-recipes-heading" className="space-y-6">
        <h2 id="published-recipes-heading" className="font-serif text-2xl font-medium text-primary">
          Published recipes
        </h2>

        {recipeCount === 0 ? (
          <EmptyState
            title="No published recipes yet"
            description={`${profile.displayName} has not published any public recipes yet.`}
            primaryAction={{ label: "Explore community recipes", href: "/explore" }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {profile.publishedRecipes.map((recipe) => {
              const totalMinutes =
                recipe.prepTime != null || recipe.cookTime != null
                  ? (recipe.prepTime ?? 0) + (recipe.cookTime ?? 0)
                  : null;
              return (
                <RecipeCard
                  key={recipe.id}
                  recipe={{
                    id: recipe.id,
                    slug: recipe.slug,
                    title: recipe.title,
                    description: recipe.description,
                    totalMinutes,
                    difficulty: recipe.difficulty,
                    servings: recipe.servings,
                    contributorName: profile.displayName,
                  }}
                />
              );
            })}
          </div>
        )}
      </section>
    </Container>
  );
}
