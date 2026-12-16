import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG, getWallpaperRow, insertWallpaper, listAllWallpapers } from "@/lib/server/data";
import { badRequest, isOurImageKitUrl, parseConfig, str } from "@/lib/server/validate";
import { SLUG_RE } from "@/lib/site";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await listAllWallpapers(), { headers: { "Cache-Control": "no-store" } });
}

/** Adds a wallpaper whose files the admin's browser has already uploaded to ImageKit. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await request.json().catch(() => ({}));

  const id = str(b.id, 60);
  const title = str(b.title, 80);
  const category = str(b.category, 40).toLowerCase();
  const width = Number(b.width);
  const height = Number(b.height);
  const config = parseConfig(b.config ?? {});
  if (!SLUG_RE.test(id)) return badRequest("The id may use only a-z, 0-9 and dashes.");
  if (!title) return badRequest("Give it a title.");
  if (!SLUG_RE.test(category)) return badRequest("The category may use only a-z, 0-9 and dashes.");
  if (!(width > 0 && height > 0 && width <= 10000 && height <= 10000)) return badRequest("Unknown image size.");
  if (!config) return badRequest("Invalid config.");
  for (const k of ["imageUrl", "depthUrl", "thumbUrl"]) {
    if (!isOurImageKitUrl(b[k])) return badRequest(`${k} must be an uploaded ImageKit file.`);
  }
  if (await getWallpaperRow(id)) return Response.json({ error: `A wallpaper "${id}" already exists.` }, { status: 409 });

  await insertWallpaper({
    id,
    title,
    category,
    width: Math.round(width),
    height: Math.round(height),
    imageUrl: b.imageUrl,
    depthUrl: b.depthUrl,
    thumbUrl: b.thumbUrl,
    imageFileId: str(b.imageFileId, 100),
    depthFileId: str(b.depthFileId, 100),
    thumbFileId: str(b.thumbFileId, 100),
    config,
    published: b.published === true,
  });
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listAllWallpapers());
}
