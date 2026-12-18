/**
 * Validates a `returnTo` / callback redirect target to prevent open-redirect
 * attacks (SEC-07). Only relative same-origin paths starting with a single `/`
 * are permitted.
 */
export function sanitizeReturnTo(raw: string | null | undefined, fallback = "/"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;

  // Reject scheme-like prefixes or protocol tricks embedded after slash
  try {
    const parsed = new URL(trimmed, "https://openrecipe.local");
    if (parsed.origin !== "https://openrecipe.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
