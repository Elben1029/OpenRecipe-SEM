"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import { updateMemberProfile, type UpdateProfileResult } from "./service";

export interface ProfileActionState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  username?: string;
}

export async function updateProfileAction(
  _prevState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  try {
    const actor = await requireActiveMember();
    const previousUsername = actor.username;

    const result: UpdateProfileResult = await updateMemberProfile(getDb(), actor, {
      displayName: String(formData.get("displayName") ?? ""),
      username: String(formData.get("username") ?? ""),
      bio: String(formData.get("bio") ?? ""),
    });

    if (!result.ok) {
      return {
        status: "error",
        message: result.formError,
        fieldErrors: result.fieldErrors,
      };
    }

    revalidatePath("/settings/profile");
    revalidatePath(`/users/${previousUsername}`);
    revalidatePath(`/users/${result.profile.username}`);

    return {
      status: "success",
      message: "Your profile changes have been saved.",
      username: result.profile.username,
    };
  } catch (error) {
    if (error instanceof AuthError) {
      return {
        status: "error",
        message: error.message,
      };
    }
    return {
      status: "error",
      message: "Could not save profile changes. Please try again.",
    };
  }
}
