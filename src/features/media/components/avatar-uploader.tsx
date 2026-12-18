"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { compressImageFile } from "@/lib/client-image";
import { getAvatarUrl } from "@/lib/media-validation";

interface AvatarUploaderProps {
  displayName: string;
  initialAvatarKey: string | null;
}

export function AvatarUploader({ displayName, initialAvatarKey }: AvatarUploaderProps) {
  const router = useRouter();
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    initialAvatarKey ? getAvatarUrl(initialAvatarKey) : null,
  );
  const [uploading, setUploading] = useState(false);

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  async function handleFileChange(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 400,
        maxHeight: 400,
        quality: 0.85,
      });

      const formData = new FormData();
      formData.set("file", compressed);

      const response = await fetch("/api/media/avatar", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error || "Could not upload profile photo.");
      }

      setAvatarUrl(payload.url);
      toast({ title: "Profile photo updated", variant: "success" });
      router.refresh();
    } catch (err) {
      toast({
        title: "Avatar upload failed",
        description: err instanceof Error ? err.message : "Please try another image.",
        variant: "error",
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-secondary font-serif text-2xl font-medium text-primary">
        {avatarUrl ? (
          <img src={avatarUrl} alt={displayName} className="h-full w-full object-cover" />
        ) : (
          <span>{initials || "OR"}</span>
        )}
      </div>

      <div className="space-y-1.5">
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
        >
          <Camera className="size-4" aria-hidden="true" />
          {uploading ? "Uploading..." : avatarUrl ? "Change photo" : "Upload photo"}
        </Button>
        <p className="text-xs text-muted-foreground">
          Square portrait up to 5 MB (automatically resized to 400 &times; 400 WebP).
        </p>
      </div>
    </div>
  );
}
