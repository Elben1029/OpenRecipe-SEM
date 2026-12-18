"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RecipeCard, type RecipeCardItem } from "@/components/shared/recipe-card";
import { EmptyState } from "@/components/shared/state-views";
import { useToast } from "@/components/ui/toast";
import { toggleBookmarkAction } from "@/features/cookbook/actions";

interface CookbookGridProps {
  initialRecipes: RecipeCardItem[];
}

export function CookbookGrid({ initialRecipes }: CookbookGridProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [recipes, setRecipes] = useState(initialRecipes);
  const [, startTransition] = useTransition();

  function handleRemove(recipeId: string) {
    const previous = recipes;
    const removed = recipes.find((r) => r.id === recipeId);
    setRecipes((prev) => prev.filter((r) => r.id !== recipeId));

    startTransition(async () => {
      const result = await toggleBookmarkAction(recipeId, false, removed?.slug);
      if (!result.ok) {
        setRecipes(previous);
        toast({
          title: "Could not remove bookmark",
          description: result.message,
          variant: "error",
        });
        return;
      }
      toast({
        title: "Removed from My Cookbook",
        description: removed ? `"${removed.title}" was removed from your saved list.` : undefined,
        variant: "info",
      });
      router.refresh();
    });
  }

  if (recipes.length === 0) {
    return (
      <EmptyState
        title="Your cookbook is empty"
        description="Save recipes you want to cook again and they will appear here."
        primaryAction={{ label: "Explore recipes", href: "/explore" }}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.id} recipe={recipe} isSaved onToggleSave={handleRemove} />
      ))}
    </div>
  );
}
