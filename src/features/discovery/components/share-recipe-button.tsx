"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface ShareRecipeButtonProps {
  title: string;
  slug: string;
}

export function ShareRecipeButton({ title, slug }: ShareRecipeButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    const shareUrl = `${window.location.origin}/recipes/${slug}`;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url: shareUrl });
        return;
      } catch {
        // User cancelled native share or browser fell back — copy link instead.
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast({
        title: "Recipe link copied",
        description: "Share it freely — no account is needed to read it.",
        variant: "success",
      });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: "Copy link",
        description: shareUrl,
        variant: "info",
      });
    }
  }

  return (
    <Button type="button" variant="secondary" size="sm" onClick={handleShare}>
      {copied ? (
        <Check className="size-4 text-success" aria-hidden="true" />
      ) : (
        <Share2 className="size-4" aria-hidden="true" />
      )}
      <span>{copied ? "Link copied" : "Share"}</span>
    </Button>
  );
}
