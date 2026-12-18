import { NextResponse } from "next/server";
import { getAvatarsBucket, getD1Database, getRecipeImagesBucket } from "@/lib/cloudflare";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import { uploadUserAvatar } from "@/features/media/service";

export async function POST(request: Request) {
  try {
    const actor = await requireActiveMember();
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Avatar image file is required." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadUserAvatar(
      {
        d1: getD1Database(),
        recipeImagesBucket: getRecipeImagesBucket(),
        avatarsBucket: getAvatarsBucket(),
      },
      actor,
      { bytes, declaredMimeType: file.type },
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: result.status, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    return NextResponse.json(result.data, {
      status: 201,
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { error: error.message },
        {
          status: error.code === "UNAUTHENTICATED" ? 401 : 403,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
    return NextResponse.json(
      { error: "Could not upload profile photo." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
