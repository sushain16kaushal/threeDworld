import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import {
  SITE_TAG,
  deleteWallpaperRow,
  getWallpaperRow,
  listAllWallpapers,
  setFeatured,
  updateWallpaper,
  type WallpaperPatch,
} from "@/lib/server/data";
import { deleteFiles } from "@/lib/server/imagekit";
import { badRequest, parseConfig, str } from "@/lib/server/validate";
import { SLUG_RE } from "@/lib/site";

/** Changes title, category, config, published, minAppVersionCode, or makes it the hero wallpaper (featured: true). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/wallpapers/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const existing = await getWallpaperRow(id);
  if (!existing) return Response.json({ error: "Not found." }, { status: 404 });

  const b = await request.json().catch(() => ({}));
  if (existing.isPrivate && (b.published === true || b.featured === true)) {
    return badRequest("This wallpaper is private: it can't be shown on the website.");
  }
  const patch: WallpaperPatch = {};
  if ("title" in b) {
    patch.title = str(b.title, 80);
    if (!patch.title) return badRequest("Give it a title.");
  }
  if ("category" in b) {
    patch.category = str(b.category, 40).toLowerCase();
    if (!SLUG_RE.test(patch.category)) return badRequest("The category may use only a-z, 0-9 and dashes.");
  }
  if ("config" in b) {
    const config = parseConfig(b.config);
    if (!config) return badRequest("Invalid config.");
    patch.config = config;
  }
  if ("minAppVersionCode" in b) {
    const v = b.minAppVersionCode;
    if (v !== null && !(Number.isInteger(v) && v >= 1 && v <= 2_100_000_000)) {
      return badRequest("The app version code must be a whole number from 1, or empty.");
    }
    patch.minAppVersionCode = v;
  }
  if ("published" in b) {
    if (b.published === false && existing.featured) return badRequest("Pick another hero wallpaper before hiding this one.");
    patch.published = b.published === true;
  }

  await updateWallpaper(id, patch);
  if (b.featured === true) await setFeatured(id);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listAllWallpapers());
}

/** Removes the wallpaper and its files on ImageKit. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/wallpapers/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const existing = await getWallpaperRow(id);
  if (!existing) return Response.json({ error: "Not found." }, { status: 404 });
  if (existing.featured) return badRequest("Pick another hero wallpaper before deleting this one.");

  await deleteWallpaperRow(id);
  await deleteFiles([existing.imageFileId, existing.depthFileId, existing.thumbFileId, existing.bgFileId, existing.loopFileId]);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listAllWallpapers());
}
