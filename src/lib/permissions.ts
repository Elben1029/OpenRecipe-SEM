import { headers } from "next/headers";
import { getAuth, type AuthRuntimeEnv } from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getDb } from "@/db";
import { ensureProfileForUser, type ViewerProfile } from "@/features/profiles/service";

export type AuthErrorCode = "UNAUTHENTICATED" | "SUSPENDED" | "FORBIDDEN";

export class AuthError extends Error {
  readonly code: AuthErrorCode;

  constructor(code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

export function assertActiveMember(viewer: ViewerProfile | null): ViewerProfile {
  if (!viewer) {
    throw new AuthError("UNAUTHENTICATED", "Sign in is required to perform this action.");
  }
  if (viewer.status !== "active") {
    throw new AuthError("SUSPENDED", "This account is currently restricted.");
  }
  return viewer;
}

export function assertActiveAdmin(viewer: ViewerProfile | null): ViewerProfile {
  const active = assertActiveMember(viewer);
  if (active.role !== "admin") {
    throw new AuthError("FORBIDDEN", "Administrator permissions are required.");
  }
  return active;
}

export function assertResourceOwner(viewer: ViewerProfile, ownerId: string): void {
  assertActiveMember(viewer);
  if (viewer.userId !== ownerId) {
    throw new AuthError("FORBIDDEN", "You do not have permission to modify this resource.");
  }
}

/**
 * Resolves the verified Better Auth session and its corresponding application profile.
 * Never trusts client-supplied identity or role fields.
 */
export async function getCurrentViewer(): Promise<ViewerProfile | null> {
  try {
    const auth = getAuth();
    const requestHeaders = await headers();
    const sessionData = await auth.api.getSession({ headers: requestHeaders });

    if (!sessionData?.user) {
      return null;
    }

    const env = getCloudflareEnv() as unknown as AuthRuntimeEnv;
    const db = getDb(env.DB);

    return await ensureProfileForUser(
      db,
      {
        id: sessionData.user.id,
        name: sessionData.user.name,
        email: sessionData.user.email,
      },
      env.ADMIN_BOOTSTRAP_EMAILS,
    );
  } catch {
    return null;
  }
}

export async function requireActiveMember(): Promise<ViewerProfile> {
  const viewer = await getCurrentViewer();
  return assertActiveMember(viewer);
}

export async function requireActiveAdmin(): Promise<ViewerProfile> {
  const viewer = await getCurrentViewer();
  return assertActiveAdmin(viewer);
}
