"use client";

import { MAX_IMAGE_BYTES } from "@/lib/media-validation";

export interface CompressOptions {
  maxWidth: number;
  maxHeight: number;
  quality?: number;
}

/**
 * Compresses and resizes a selected image file in the browser using `<canvas>`.
 * Re-encoding to WebP (or JPEG fallback) also strips EXIF/GPS location metadata
 * and reduces R2 storage/egress footprint (Document 03 §8).
 */
export async function compressImageFile(file: File, options: CompressOptions): Promise<File> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("Please choose an image smaller than 5 MB.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, options.maxWidth / bitmap.width, options.maxHeight / bitmap.height);
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const quality = options.quality ?? 0.82;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((result) => resolve(result), "image/webp", quality),
    );

    if (!blob) {
      return file;
    }

    const mimeType = blob.type === "image/webp" ? "image/webp" : "image/jpeg";
    const ext = mimeType === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";

    return new File([blob], `${baseName}.${ext}`, { type: mimeType });
  } finally {
    bitmap.close();
  }
}
