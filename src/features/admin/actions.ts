"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCloudflareEnv, getD1Database } from "@/lib/cloudflare";
import { AuthError, requireActiveAdmin, requireActiveMember } from "@/lib/permissions";
import { verifyTurnstileToken } from "@/lib/security";
import type { CategoryType } from "@/db/schema";
import {
  createAdminCategory,
  moderateRecipeVisibility,
  moderateUserAccount,
  reviewReport,
  submitRecipeReport,
  toggleCategoryActive,
  type AdminActionResult,
} from "./service";

export async function submitReportAction(input: {
  recipeId: string;
  reason: string;
  description?: string;
  turnstileToken?: string;
}): Promise<AdminActionResult<{ reportId: string }>> {
  try {
    const actor = await requireActiveMember();
    const env = getCloudflareEnv() as unknown as { TURNSTILE_SECRET_KEY?: string };
    const reqHeaders = await headers();
    const turnstile = await verifyTurnstileToken({
      token: input.turnstileToken,
      secretKey: env.TURNSTILE_SECRET_KEY,
      remoteIp: reqHeaders.get("cf-connecting-ip"),
    });
    if (!turnstile.ok) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: turnstile.message ?? "Verification failed.",
      };
    }

    const res = await submitRecipeReport(getD1Database(), actor, input);
    if (res.ok) {
      revalidatePath("/admin");
      revalidatePath("/admin/reports");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false, code: "FORBIDDEN", message: error.message };
    }
    return { ok: false, code: "VALIDATION_ERROR", message: "Could not submit report." };
  }
}

export async function moderateRecipeAction(params: {
  recipeId: string;
  targetStatus: "hidden" | "published";
  reason: string;
  reportId?: string;
}) {
  try {
    const admin = await requireActiveAdmin();
    const res = await moderateRecipeVisibility(getD1Database(), admin, params);
    if (res.ok) {
      revalidatePath("/");
      revalidatePath("/explore");
      revalidatePath("/admin");
      revalidatePath("/admin/recipes");
      revalidatePath("/admin/reports");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false as const, code: "FORBIDDEN" as const, message: error.message };
    }
    return {
      ok: false as const,
      code: "VALIDATION_ERROR" as const,
      message: "Moderation action failed.",
    };
  }
}

export async function reviewReportAction(params: {
  reportId: string;
  outcome: "resolved" | "dismissed";
  resolution: string;
}) {
  try {
    const admin = await requireActiveAdmin();
    const res = await reviewReport(getD1Database(), admin, params);
    if (res.ok) {
      revalidatePath("/admin");
      revalidatePath("/admin/reports");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false as const, code: "FORBIDDEN" as const, message: error.message };
    }
    return {
      ok: false as const,
      code: "VALIDATION_ERROR" as const,
      message: "Could not update report.",
    };
  }
}

export async function moderateUserAction(params: {
  targetUserId: string;
  targetStatus: "suspended" | "active";
  reason: string;
}) {
  try {
    const admin = await requireActiveAdmin();
    const res = await moderateUserAccount(getD1Database(), admin, params);
    if (res.ok) {
      revalidatePath("/admin");
      revalidatePath("/admin/users");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false as const, code: "FORBIDDEN" as const, message: error.message };
    }
    return {
      ok: false as const,
      code: "VALIDATION_ERROR" as const,
      message: "User moderation failed.",
    };
  }
}

export async function createCategoryAction(params: {
  name: string;
  slug?: string;
  type: CategoryType;
  description?: string;
}) {
  try {
    const admin = await requireActiveAdmin();
    const res = await createAdminCategory(getD1Database(), admin, params);
    if (res.ok) {
      revalidatePath("/categories");
      revalidatePath("/explore");
      revalidatePath("/admin/categories");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false as const, code: "FORBIDDEN" as const, message: error.message };
    }
    return {
      ok: false as const,
      code: "VALIDATION_ERROR" as const,
      message: "Could not create category.",
    };
  }
}

export async function toggleCategoryAction(categoryId: string, isActive: boolean) {
  try {
    const admin = await requireActiveAdmin();
    const res = await toggleCategoryActive(getD1Database(), admin, categoryId, isActive);
    if (res.ok) {
      revalidatePath("/categories");
      revalidatePath("/explore");
      revalidatePath("/admin/categories");
    }
    return res;
  } catch (error) {
    if (error instanceof AuthError) {
      return { ok: false as const, code: "FORBIDDEN" as const, message: error.message };
    }
    return {
      ok: false as const,
      code: "VALIDATION_ERROR" as const,
      message: "Could not update category.",
    };
  }
}
