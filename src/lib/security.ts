export interface TurnstileVerifyResult {
  ok: boolean;
  message?: string;
}

/**
 * Server-side Cloudflare Turnstile verification (MOD-07).
 * Enforced whenever `TURNSTILE_SECRET_KEY` is configured in the environment.
 */
export async function verifyTurnstileToken(params: {
  token: string | null | undefined;
  secretKey: string | null | undefined;
  remoteIp?: string | null;
}): Promise<TurnstileVerifyResult> {
  const secret = params.secretKey?.trim();
  if (!secret) {
    return { ok: true };
  }

  const token = params.token?.trim();
  if (!token) {
    return { ok: false, message: "Please complete the verification challenge before submitting." };
  }

  try {
    const body = new URLSearchParams();
    body.set("secret", secret);
    body.set("response", token);
    if (params.remoteIp) {
      body.set("remoteip", params.remoteIp);
    }

    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    if (!res.ok) {
      return { ok: false, message: "Verification service could not be reached. Please try again." };
    }

    const data = (await res.json()) as { success?: boolean };
    if (!data.success) {
      return { ok: false, message: "Verification failed. Please retry the challenge." };
    }
    return { ok: true };
  } catch {
    return { ok: false, message: "Verification check failed. Please try again." };
  }
}

/**
 * Durable D1-backed rate limit for abuse-prone report submissions (MOD-07).
 * Caps a member to `maxPerHour` reports within any rolling 60-minute window.
 */
export async function checkReportRateLimit(
  d1: D1Database,
  reporterId: string,
  maxPerHour = 10,
): Promise<{ allowed: boolean; message?: string }> {
  const oneHourAgo = Math.floor(Date.now() / 1000) - 3600;
  const row = await d1
    .prepare("SELECT COUNT(*) AS count FROM reports WHERE reporter_id = ? AND created_at >= ?")
    .bind(reporterId, oneHourAgo)
    .first<{ count: number }>();

  if (Number(row?.count ?? 0) >= maxPerHour) {
    return {
      allowed: false,
      message:
        "You have submitted too many reports recently. Please wait before submitting another.",
    };
  }
  return { allowed: true };
}
