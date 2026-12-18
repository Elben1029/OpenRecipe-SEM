import { NextResponse } from "next/server";
import { getAvatarsBucket, getD1Database, getRecipeImagesBucket } from "@/lib/cloudflare";
import { AuthError, requireActiveMember } from "@/lib/permissions";
import { deleteRecipeImage, uploadRecipeImage } from "@/features/media/service";

export async function POST(request: Request) {
  try {
    const actor = await requireActiveMember();
    const formData = await request.formData();

    const recipeId = String(formData.get("recipeId") ?? "").trim();
    const imageTypeRaw = String(formData.get("imageType") ?? "cover").trim();
    const altText = String(formData.get("altText") ?? "").trim();
    const file = formData.get("file");

    if (!recipeId || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Recipe ID and image file are required." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (imageTypeRaw !== "cover" && imageTypeRaw !== "gallery") {
      return NextResponse.json(
        { error: "Invalid image type." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadRecipeImage(
      {
        d1: getD1Database(),
        recipeImagesBucket: getRecipeImagesBucket(),
        avatarsBucket: getAvatarsBucket(),
      },
      actor,
      {
        recipeId,
        imageType: imageTypeRaw,
        altText,
        bytes,
        declaredMimeType: file.type,
      },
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
      { error: "Upload failed. Please try again." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const actor = await requireActiveMember();
    const url = new URL(request.url);
    const imageId = url.searchParams.get("id")?.trim();

    if (!imageId) {
      return NextResponse.json(
        { error: "Image ID is required." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const result = await deleteRecipeImage(
      {
        d1: getD1Database(),
        recipeImagesBucket: getRecipeImagesBucket(),
        avatarsBucket: getAvatarsBucket(),
      },
      actor,
      imageId,
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.message },
        { status: result.status, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    return NextResponse.json(result.data, {
      status: 200,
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
      { error: "Could not delete image." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
