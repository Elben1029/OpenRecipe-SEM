"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Edit3, Eye, EyeOff, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { deleteRecipeAction, unpublishRecipeAction } from "@/features/recipes/actions";
import type { MyRecipeSummary } from "@/features/recipes/service";

interface MyRecipesListProps {
  recipes: MyRecipeSummary[];
}

function formatUpdatedDate(unixSeconds: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(unixSeconds * 1000));
}

export function MyRecipesList({ recipes }: MyRecipesListProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState<MyRecipeSummary | null>(null);

  function handleUnpublish(recipe: MyRecipeSummary) {
    startTransition(async () => {
      const result = await unpublishRecipeAction(recipe.id, recipe.version);
      if (!result.ok) {
        toast({ title: "Could not unpublish", description: result.message, variant: "error" });
        return;
      }
      toast({
        title: "Moved to drafts",
        description: `"${recipe.title}" is now private.`,
        variant: "info",
      });
      router.refresh();
    });
  }

  function handleDeleteConfirmed() {
    if (!confirmDelete) return;
    const target = confirmDelete;
    startTransition(async () => {
      const result = await deleteRecipeAction(target.id, target.version);
      setConfirmDelete(null);
      if (!result.ok) {
        toast({ title: "Could not delete", description: result.message, variant: "error" });
        return;
      }
      toast({
        title: "Recipe deleted",
        description: `"${target.title}" has been removed.`,
        variant: "success",
      });
      router.refresh();
    });
  }

  return (
    <>
      <ul className="space-y-3">
        {recipes.map((recipe) => {
          const isHidden = recipe.status === "hidden";
          const isPublished = recipe.status === "published";
          return (
            <li
              key={recipe.id}
              className="flex flex-col justify-between gap-4 rounded-[14px] border border-border bg-card p-4 sm:flex-row sm:items-center sm:p-5"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-serif text-lg font-medium text-foreground">{recipe.title}</h2>
                  <Badge variant={isPublished ? "success" : isHidden ? "warning" : "neutral"}>
                    {isPublished ? "Published" : isHidden ? "Hidden by moderator" : "Draft"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Updated {formatUpdatedDate(recipe.updatedAt)}
                  {isHidden ? " · Hidden pending moderator review and cannot be republished." : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isPublished ? (
                  <Button asChild variant="ghost" size="sm">
                    <Link href={`/recipes/${recipe.slug}`}>
                      <Eye className="size-4" aria-hidden="true" />
                      View
                    </Link>
                  </Button>
                ) : null}

                {!isHidden ? (
                  <Button asChild variant="secondary" size="sm">
                    <Link href={`/my-recipes/${recipe.id}/edit`}>
                      <Edit3 className="size-4" aria-hidden="true" />
                      Edit
                    </Link>
                  </Button>
                ) : null}

                {isPublished ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleUnpublish(recipe)}
                  >
                    <EyeOff className="size-4" aria-hidden="true" />
                    Unpublish
                  </Button>
                ) : null}

                {!isHidden ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    onClick={() => setConfirmDelete(recipe)}
                    className="text-destructive hover:bg-destructive-surface hover:text-destructive"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    Delete
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={Boolean(confirmDelete)}
        onOpenChange={(open) => !open && setConfirmDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete recipe?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{confirmDelete?.title}&rdquo;? It will be
              removed from your list and will no longer be publicly accessible.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleDeleteConfirmed}
            >
              {isPending ? "Deleting..." : "Delete recipe"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
