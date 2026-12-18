"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { toggleBookmarkAction } from "@/features/cookbook/actions";
import { cn } from "@/lib/utils";

interface BookmarkButtonProps {
  recipeId: string;
  recipeSlug: string;
  initialSaved: boolean;
  isAuthenticated: boolean;
}

export function BookmarkButton({
  recipeId,
  recipeSlug,
  initialSaved,
  isAuthenticated,
}: BookmarkButtonProps) {
  const { toast } = useToast();
  const [saved, setSaved] = useState(initialSaved);
  const [isPending, startTransition] = useTransition();

  if (!isAuthenticated) {
    return (
      <Button asChild variant="secondary" size="sm">
        <Link href={`/login?returnTo=${encodeURIComponent(`/recipes/${recipeSlug}`)}`}>
          <Bookmark className="size-4" aria-hidden="true" />
          <span>Save</span>
        </Link>
      </Button>
    );
  }

  function handleToggle() {
    const nextSaved = !saved;
    setSaved(nextSaved);

    startTransition(async () => {
      const result = await toggleBookmarkAction(recipeId, nextSaved, recipeSlug);
      if (!result.ok) {
        setSaved(!nextSaved);
        toast({
          title: "Could not update cookbook",
          description: result.message,
          variant: "error",
        });
        return;
      }
      toast({
        title: result.saved ? "Saved to My Cookbook" : "Removed from My Cookbook",
        variant: result.saved ? "success" : "info",
      });
    });
  }

  return (
    <Button
      type="button"
      variant={saved ? "primary" : "secondary"}
      size="sm"
      disabled={isPending}
      aria-pressed={saved}
      onClick={handleToggle}
    >
      <Bookmark className={cn("size-4", saved && "fill-current")} aria-hidden="true" />
      <span>{saved ? "Saved" : "Save"}</span>
    </Button>
  );
}
