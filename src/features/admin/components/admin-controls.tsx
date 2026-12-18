"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import type { CategoryType } from "@/db/schema";
import {
  createCategoryAction,
  moderateRecipeAction,
  moderateUserAction,
  reviewReportAction,
  toggleCategoryAction,
} from "@/features/admin/actions";

export function ModerationConfirmButton({
  label,
  title,
  description,
  variant = "secondary",
  onConfirm,
}: {
  label: string;
  title: string;
  description: string;
  variant?: "primary" | "secondary" | "destructive" | "ghost";
  onConfirm: (reason: string) => Promise<{ ok: boolean; message?: string }>;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const res = await onConfirm(reason);
      if (!res.ok) {
        setError(res.message ?? "Action failed.");
        return;
      }
      setOpen(false);
      setReason("");
      toast({ title: "Moderation action recorded", variant: "success" });
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant={variant} size="sm" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            {error ? (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            ) : null}
            <FormField id="mod-reason" label="Audit reason" required>
              <Textarea
                id="mod-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={3}
                placeholder="Record a clear justification for the audit log..."
              />
            </FormField>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant={variant === "destructive" ? "destructive" : "primary"}
              disabled={isPending}
              onClick={handleConfirm}
            >
              {isPending ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ReportRowActions({
  reportId,
  recipeId,
  recipeTitle,
  recipeStatus,
}: {
  reportId: string;
  recipeId: string;
  recipeTitle: string;
  recipeStatus: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {recipeStatus === "published" ? (
        <ModerationConfirmButton
          label="Hide recipe & resolve"
          title={`Hide "${recipeTitle}"?`}
          description="This hides the recipe from public discovery, removes it from search, resolves the report, and writes an audit log entry."
          variant="destructive"
          onConfirm={(reason) =>
            moderateRecipeAction({ recipeId, targetStatus: "hidden", reason, reportId })
          }
        />
      ) : null}
      <ModerationConfirmButton
        label="Dismiss report"
        title="Dismiss report?"
        description="Mark this report as dismissed while keeping the recipe unchanged."
        variant="secondary"
        onConfirm={(resolution) =>
          reviewReportAction({ reportId, outcome: "dismissed", resolution })
        }
      />
    </div>
  );
}

export function RecipeModerationButtons({
  recipeId,
  recipeTitle,
  status,
}: {
  recipeId: string;
  recipeTitle: string;
  status: string;
}) {
  if (status === "published") {
    return (
      <ModerationConfirmButton
        label="Hide"
        title={`Hide "${recipeTitle}"?`}
        description="Removes the recipe from public browsing and search immediately."
        variant="destructive"
        onConfirm={(reason) => moderateRecipeAction({ recipeId, targetStatus: "hidden", reason })}
      />
    );
  }
  if (status === "hidden") {
    return (
      <ModerationConfirmButton
        label="Restore"
        title={`Restore "${recipeTitle}"?`}
        description="Returns this recipe to published status and re-indexes it for public search."
        variant="primary"
        onConfirm={(reason) =>
          moderateRecipeAction({ recipeId, targetStatus: "published", reason })
        }
      />
    );
  }
  return null;
}

export function UserModerationButtons({
  userId,
  username,
  status,
  isSelf,
}: {
  userId: string;
  username: string;
  status: string;
  isSelf: boolean;
}) {
  if (isSelf) return null;
  if (status === "active") {
    return (
      <ModerationConfirmButton
        label="Suspend"
        title={`Suspend @${username}?`}
        description="Immediately revokes active sessions and blocks protected member mutations."
        variant="destructive"
        onConfirm={(reason) =>
          moderateUserAction({ targetUserId: userId, targetStatus: "suspended", reason })
        }
      />
    );
  }
  if (status === "suspended") {
    return (
      <ModerationConfirmButton
        label="Restore"
        title={`Restore @${username}?`}
        description="Restores account access so the member can sign in and participate again."
        variant="primary"
        onConfirm={(reason) =>
          moderateUserAction({ targetUserId: userId, targetStatus: "active", reason })
        }
      />
    );
  }
  return null;
}

export function CreateCategoryForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [type, setType] = useState<CategoryType>("cuisine");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createCategoryAction({ name, type, description });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      setName("");
      setDescription("");
      toast({ title: "Category created", variant: "success" });
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-12">
      {error ? (
        <p role="alert" className="text-sm font-medium text-destructive sm:col-span-12">
          {error}
        </p>
      ) : null}
      <div className="sm:col-span-4">
        <FormField id="cat-name" label="Category name" required>
          <Input
            id="cat-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Sarawak Traditional"
            required
          />
        </FormField>
      </div>
      <div className="sm:col-span-3">
        <FormField id="cat-type" label="Type" required>
          <select
            id="cat-type"
            value={type}
            onChange={(e) => setType(e.target.value as CategoryType)}
            className="flex min-h-11 w-full rounded-[10px] border border-border bg-card px-3 text-sm text-foreground"
          >
            <option value="meal">Meal</option>
            <option value="cuisine">Cuisine</option>
            <option value="diet">Diet</option>
            <option value="occasion">Occasion</option>
            <option value="tag">Tag</option>
          </select>
        </FormField>
      </div>
      <div className="sm:col-span-3">
        <FormField id="cat-desc" label="Description">
          <Input
            id="cat-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional summary"
          />
        </FormField>
      </div>
      <div className="flex items-end sm:col-span-2">
        <Button type="submit" disabled={isPending} className="w-full">
          {isPending ? "Adding..." : "Add"}
        </Button>
      </div>
    </form>
  );
}

export function ToggleCategoryButton({
  categoryId,
  isActive,
}: {
  categoryId: string;
  isActive: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          const res = await toggleCategoryAction(categoryId, !isActive);
          if (!res.ok) {
            toast({ title: "Update failed", description: res.message, variant: "error" });
            return;
          }
          toast({
            title: isActive ? "Category archived" : "Category reactivated",
            variant: "info",
          });
          router.refresh();
        });
      }}
    >
      {isActive ? "Archive" : "Reactivate"}
    </Button>
  );
}
