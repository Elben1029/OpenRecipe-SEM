import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, validateImageBytes } from "@/lib/media-validation";

// Minimal valid 1x1 PNG header + IHDR
function makeValidPngBytes(width = 800, height = 600): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(buf.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return buf;
}

// Minimal valid VP8X WebP header
function makeValidWebpBytes(width = 1200, height = 900): Uint8Array {
  const buf = new Uint8Array(32);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  const w = width - 1;
  const h = height - 1;
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

describe("validateImageBytes (MED-02)", () => {
  it("accepts valid PNG and WebP headers and extracts dimensions", () => {
    const pngRes = validateImageBytes(makeValidPngBytes(640, 480), "image/png");
    expect(pngRes.ok).toBe(true);
    if (pngRes.ok) {
      expect(pngRes.info.mimeType).toBe("image/png");
      expect(pngRes.info.width).toBe(640);
      expect(pngRes.info.height).toBe(480);
    }

    const webpRes = validateImageBytes(makeValidWebpBytes(1200, 900), "image/webp");
    expect(webpRes.ok).toBe(true);
    if (webpRes.ok) {
      expect(webpRes.info.mimeType).toBe("image/webp");
      expect(webpRes.info.width).toBe(1200);
      expect(webpRes.info.height).toBe(900);
    }
  });

  it("rejects spoofed HTML/script bytes masquerading as WebP", () => {
    const spoofed = new TextEncoder().encode("<script>alert(1)</script>");
    const res = validateImageBytes(spoofed, "image/webp");
    expect(res.ok).toBe(false);
  });

  it("rejects mismatched declared MIME type", () => {
    const pngBytes = makeValidPngBytes(200, 200);
    const res = validateImageBytes(pngBytes, "image/jpeg");
    expect(res.ok).toBe(false);
  });

  it("rejects files exceeding 5 MB or 4096px dimensions", () => {
    const oversized = new Uint8Array(MAX_IMAGE_BYTES + 1);
    expect(validateImageBytes(oversized, "image/png").ok).toBe(false);
    expect(validateImageBytes(makeValidPngBytes(5000, 5000), "image/png").ok).toBe(false);
  });
});
