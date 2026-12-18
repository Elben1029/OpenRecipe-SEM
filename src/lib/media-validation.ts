export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (Document 03 §8)
export const MAX_IMAGE_DIMENSION = 4096;
export const MAX_GALLERY_IMAGES = 4; // 1 cover + up to 4 extra images (Document 01 §5)

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export interface ValidatedImageInfo {
  mimeType: AllowedImageMimeType;
  extension: "jpg" | "png" | "webp";
  width: number;
  height: number;
  sizeBytes: number;
}

export type ImageValidationResult =
  { ok: true; info: ValidatedImageInfo } | { ok: false; message: string };

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) |
      ((bytes[offset + 1] ?? 0) << 16) |
      ((bytes[offset + 2] ?? 0) << 8) |
      (bytes[offset + 3] ?? 0)) >>>
    0
  );
}

function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  if (!isPng) return null;
  const width = readUint32BE(bytes, 16);
  const height = readUint32BE(bytes, 20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function parseJpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 4 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = bytes[offset + 1] ?? 0;
    // Skip padding bytes and standalone markers
    if (
      marker === 0xff ||
      marker === 0x00 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd9)
    ) {
      offset += 2;
      continue;
    }
    const segmentLength = readUint16BE(bytes, offset + 2);
    if (segmentLength < 2 || offset + 2 + segmentLength > bytes.length) {
      return null;
    }
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && offset + 9 <= bytes.length) {
      const height = readUint16BE(bytes, offset + 5);
      const width = readUint16BE(bytes, offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    offset += 2 + segmentLength;
  }
  return null;
}

function parseWebpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const riff =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  if (!riff) return null;

  const chunk = String.fromCharCode(bytes[12] ?? 0, bytes[13] ?? 0, bytes[14] ?? 0, bytes[15] ?? 0);

  if (chunk === "VP8X" && bytes.length >= 30) {
    const width = 1 + readUint24LE(bytes, 24);
    const height = 1 + readUint24LE(bytes, 27);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
    const b0 = bytes[21] ?? 0;
    const b1 = bytes[22] ?? 0;
    const b2 = bytes[23] ?? 0;
    const b3 = bytes[24] ?? 0;
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (chunk === "VP8 " && bytes.length >= 30) {
    // Check VP8 keyframe start code 0x9d 0x01 0x2a at offset 23..25
    if (bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      const width = ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 0x3fff;
      const height = ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
  }

  return null;
}

/**
 * Validates actual image bytes by inspecting magic headers and embedded dimensions.
 * Never trusts client-declared MIME types alone (MED-02).
 */
export function validateImageBytes(
  bytes: Uint8Array,
  declaredMimeType?: string | null,
): ImageValidationResult {
  if (bytes.byteLength === 0) {
    return { ok: false, message: "Image file is empty." };
  }
  if (bytes.byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, message: "Image exceeds the 5 MB maximum upload size." };
  }

  let detected: {
    mimeType: AllowedImageMimeType;
    extension: "jpg" | "png" | "webp";
    width: number;
    height: number;
  } | null = null;

  const png = parsePngDimensions(bytes);
  if (png) {
    detected = { mimeType: "image/png", extension: "png", ...png };
  } else {
    const jpeg = parseJpegDimensions(bytes);
    if (jpeg) {
      detected = { mimeType: "image/jpeg", extension: "jpg", ...jpeg };
    } else {
      const webp = parseWebpDimensions(bytes);
      if (webp) {
        detected = { mimeType: "image/webp", extension: "webp", ...webp };
      }
    }
  }

  if (!detected) {
    return {
      ok: false,
      message: "Unsupported or corrupted image file. Upload a valid JPEG, PNG, or WebP photo.",
    };
  }

  if (
    declaredMimeType &&
    declaredMimeType !== "application/octet-stream" &&
    declaredMimeType !== detected.mimeType
  ) {
    return {
      ok: false,
      message: "Image file content does not match its declared file type.",
    };
  }

  if (detected.width > MAX_IMAGE_DIMENSION || detected.height > MAX_IMAGE_DIMENSION) {
    return {
      ok: false,
      message: `Image dimensions must not exceed ${MAX_IMAGE_DIMENSION} × ${MAX_IMAGE_DIMENSION} px.`,
    };
  }

  return {
    ok: true,
    info: {
      ...detected,
      sizeBytes: bytes.byteLength,
    },
  };
}

export function getRecipeImageUrl(objectKey: string): string {
  return `/api/media/recipes/${objectKey}`;
}

export function getAvatarUrl(objectKey: string): string {
  return `/api/media/avatars/${objectKey}`;
}
