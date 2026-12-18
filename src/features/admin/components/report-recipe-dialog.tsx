"use client";

import { useState, useTransition } from "react";
import { Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { submitReportAction } from "@/features/admin/actions";

interface ReportRecipeDialogProps {
  recipeId: string;
  recipeTitle: string;
}

export function ReportRecipeDialog({ recipeId, recipeTitle }: ReportRecipeDialogProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("spam");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await submitReportAction({
        recipeId,
        reason,
        description,
      });

      if (!res.ok) {
        setError(res.message);
        return;
      }

      setOpen(false);
      setDescription("");
      toast({
        title: "Report submitted",
        description: "Thank you. A moderator will review this recipe.",
        variant: "success",
      });
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="text-muted-foreground">
          <Flag className="size-4" aria-hidden="true" />
          <span>Report</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report recipe</DialogTitle>
          <DialogDescription>
            Let moderators know if &ldquo;{recipeTitle}&rdquo; contains unsafe instructions,
            copyright issues, or spam.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <FormField id="report-reason" label="Reason" required>
            <select
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex min-h-11 w-full rounded-[10px] border border-border bg-card px-3.5 py-2 text-sm text-foreground"
            >
              <option value="spam">Spam or promotional content</option>
              <option value="copyright">Copied text or photo without permission</option>
              <option value="unsafe_instructions">Unsafe or misleading cooking instructions</option>
              <option value="inappropriate">Inappropriate or abusive content</option>
              <option value="other">Other issue</option>
            </select>
          </FormField>

          <FormField
            id="report-description"
            label="Additional details"
            hint="Optional context to help moderators review quickly."
          >
            <Textarea
              id="report-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={600}
              rows={3}
              placeholder="Explain what looks wrong..."
            />
          </FormField>

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={isPending}>
              {isPending ? "Submitting..." : "Submit report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
