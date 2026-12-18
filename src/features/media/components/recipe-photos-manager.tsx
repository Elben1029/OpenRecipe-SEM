"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { compressImageFile } from "@/lib/client-image";
import { getRecipeImageUrl, MAX_GALLERY_IMAGES } from "@/lib/media-validation";

export interface ManagedRecipeImage {
  id: string;
  objectKey: string;
  imageType: "cover" | "gallery" | "step";
  altText: string;
}

interface RecipePhotosManagerProps {
  recipeId?: string;
  recipeStatus: "draft" | "published" | "hidden" | "deleted";
  images: ManagedRecipeImage[];
  onEnsureDraftId: () => Promise<string | null>;
  onImagesChange: (next: ManagedRecipeImage[]) => void;
}

export function RecipePhotosManager({
  recipeId,
  recipeStatus,
  images,
  onEnsureDraftId,
  onImagesChange,
}: RecipePhotosManagerProps) {
  const { toast } = useToast();
  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [altText, setAltText] = useState("");
  const [uploading, setUploading] = useState<"cover" | "gallery" | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cover = images.find((img) => img.imageType === "cover") ?? null;
  const gallery = images.filter((img) => img.imageType === "gallery");

  async function handleUpload(file: File | undefined, imageType: "cover" | "gallery") {
    if (!file) return;
    setError(null);
    setUploading(imageType);

    try {
      const activeRecipeId = recipeId ?? (await onEnsureDraftId());
      if (!activeRecipeId) {
        setError("Enter a recipe title in Step 1 so we can save your draft before uploading.");
        return;
      }

      const compressed = await compressImageFile(file, {
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.82,
      });

      const formData = new FormData();
      formData.set("recipeId", activeRecipeId);
      formData.set("imageType", imageType);
      formData.set("altText", altText.trim());
      formData.set("file", compressed);

      const response = await fetch("/api/media/recipes", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as {
        id?: string;
        objectKey?: string;
        imageType?: "cover" | "gallery";
        altText?: string;
        error?: string;
      };

      if (!response.ok || !payload.id || !payload.objectKey || !payload.imageType) {
        throw new Error(payload.error || "Could not upload photo.");
      }

      const uploaded: ManagedRecipeImage = {
        id: payload.id,
        objectKey: payload.objectKey,
        imageType: payload.imageType,
        altText: payload.altText ?? "",
      };

      if (imageType === "cover") {
        onImagesChange([uploaded, ...images.filter((img) => img.imageType !== "cover")]);
      } else {
        onImagesChange([...images, uploaded]);
      }
      setAltText("");
      toast({
        title: imageType === "cover" ? "Cover photo uploaded" : "Gallery photo added",
        description: "Compressed and stored safely.",
        variant: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed.";
      setError(msg);
      toast({ title: "Photo upload failed", description: msg, variant: "error" });
    } finally {
      setUploading(null);
      if (coverInputRef.current) coverInputRef.current.value = "";
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  }

  async function handleDelete(img: ManagedRecipeImage) {
    setError(null);
    setDeletingId(img.id);
    try {
      const response = await fetch(`/api/media/recipes?id=${encodeURIComponent(img.id)}`, {
        method: "DELETE",
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Could not remove photo.");
      }
      onImagesChange(images.filter((item) => item.id !== img.id));
      toast({ title: "Photo removed", variant: "info" });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not remove photo.";
      setError(msg);
      toast({ title: "Could not remove photo", description: msg, variant: "error" });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-[10px] border border-destructive/30 bg-destructive-surface px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      <div className="space-y-2">
        <label htmlFor="photo-alt-text" className="block text-sm font-medium text-foreground">
          Accessible description (alt text)
        </label>
        <Input
          id="photo-alt-text"
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="e.g., Golden fried Ayam Masak Kicap garnished with sliced chilies"
          maxLength={180}
        />
      </div>

      {/* Cover photo section */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Cover photo (required to publish)
            </h3>
            <p className="text-xs text-muted-foreground">
              JPEG, PNG, or WebP up to 5 MB. Automatically optimised to WebP.
            </p>
          </div>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => handleUpload(e.target.files?.[0], "cover")}
          />
          <Button
            type="button"
            variant={cover ? "secondary" : "primary"}
            size="sm"
            disabled={uploading !== null}
            onClick={() => coverInputRef.current?.click()}
          >
            <Upload className="size-4" aria-hidden="true" />
            {uploading === "cover"
              ? "Uploading..."
              : cover
                ? "Replace cover"
                : "Upload cover photo"}
          </Button>
        </div>

        {cover ? (
          <div className="relative overflow-hidden rounded-[14px] border border-border bg-secondary">
            <img
              src={getRecipeImageUrl(cover.objectKey)}
              alt={cover.altText || "Recipe cover photo"}
              className="aspect-[4/3] w-full max-w-md object-cover"
            />
            {recipeStatus !== "published" ? (
              <div className="p-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={deletingId === cover.id}
                  onClick={() => handleDelete(cover)}
                  className="text-destructive hover:bg-destructive-surface hover:text-destructive"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Remove cover
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-muted/40 px-6 py-8 text-center">
            <ImagePlus className="size-7 text-primary/70" aria-hidden="true" />
            <p className="mt-2 text-sm text-muted-foreground">
              Upload a natural photo of your finished dish.
            </p>
          </div>
        )}
      </div>

      {/* Gallery section */}
      <div className="space-y-3 border-t border-border pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Extra gallery photos ({gallery.length}/{MAX_GALLERY_IMAGES})
            </h3>
            <p className="text-xs text-muted-foreground">
              Optional additional angles or serving shots.
            </p>
          </div>
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => handleUpload(e.target.files?.[0], "gallery")}
          />
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={uploading !== null || gallery.length >= MAX_GALLERY_IMAGES}
            onClick={() => galleryInputRef.current?.click()}
          >
            <ImagePlus className="size-4" aria-hidden="true" />
            {uploading === "gallery" ? "Uploading..." : "Add gallery photo"}
          </Button>
        </div>

        {gallery.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {gallery.map((img) => (
              <div
                key={img.id}
                className="overflow-hidden rounded-[12px] border border-border bg-card"
              >
                <img
                  src={getRecipeImageUrl(img.objectKey)}
                  alt={img.altText || "Recipe gallery photo"}
                  className="aspect-[4/3] w-full object-cover"
                />
                <div className="p-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={deletingId === img.id}
                    onClick={() => handleDelete(img)}
                    className="w-full text-destructive hover:bg-destructive-surface hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
