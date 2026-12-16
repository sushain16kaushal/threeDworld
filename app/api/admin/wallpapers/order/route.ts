import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG, listAllWallpapers, reorderWallpapers } from "@/lib/server/data";
import { badRequest } from "@/lib/server/validate";

/** Saves the gallery order: { ids: [first, ..., last] }. */
export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await request.json().catch(() => ({}));
  const ids: unknown = b.ids;
  if (!Array.isArray(ids) || !ids.every((x) => typeof x === "string") || ids.length > 1000) return badRequest("Invalid order.");
  await reorderWallpapers(ids);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listAllWallpapers());
}
