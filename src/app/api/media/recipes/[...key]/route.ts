import { getDb } from "@/db";
import { getRecipeImagesBucket } from "@/lib/cloudflare";
import { getCurrentViewer } from "@/lib/permissions";
import { authorizeRecipeImageRead } from "@/features/media/service";

interface RouteParams {
  params: Promise<{ key: string[] }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  const { key } = await params;
  const objectKey = key.join("/");
  if (!objectKey || objectKey.includes("..")) {
    return new Response("Not found", { status: 404 });
  }

  const viewer = await getCurrentViewer();
  const decision = await authorizeRecipeImageRead(getDb(), viewer, objectKey);
  if (!decision.allowed) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const object = await getRecipeImagesBucket().get(objectKey);
  if (!object) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const headers = new Headers();
  headers.set("Content-Type", object.httpMetadata?.contentType ?? decision.mimeType);
  headers.set("Cache-Control", decision.cacheControl);
  headers.set("X-Content-Type-Options", "nosniff");
  if (object.httpEtag) {
    headers.set("ETag", object.httpEtag);
  }

  return new Response(object.body, { status: 200, headers });
}
