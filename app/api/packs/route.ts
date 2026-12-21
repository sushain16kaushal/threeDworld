import { createHash } from "node:crypto";
import { getPublicSiteData } from "@/lib/server/data";
import { originalUrl } from "@/lib/site";

/**
 * Public: every published wallpaper as a pack, for the Android app's sync. The app downloads
 * a pack when it is new or its updatedAt changed, and drops packs no longer listed.
 *
 * `version` changes on any add, edit, unpublish or delete (a hash of ids + updatedAt: the
 * newest updatedAt alone would miss a delete). It is also the ETag, so an unchanged list
 * costs the app one empty 304.
 *
 * Files are the exact uploads (originalUrl): a re-encoded depth map breaks the parallax.
 */
export async function GET(request: Request) {
  const { wallpapers } = await getPublicSiteData();
  // The hero wallpaper is always published, so an empty list means the database was unreachable.
  // Say so, or the app could take it as "every wallpaper was removed".
  if (!wallpapers.length) {
    return Response.json({ error: "Temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const packs = wallpapers.map((w) => ({
    id: w.id,
    title: w.title,
    category: w.category,
    width: w.width,
    height: w.height,
    config: w.config,
    updatedAt: w.updatedAt,
    files: {
      image: originalUrl(w.imageUrl),
      depth: originalUrl(w.depthUrl),
      thumb: originalUrl(w.thumbUrl),
      bg: w.bgUrl ? originalUrl(w.bgUrl) : null,
      loop: w.loopUrl ? originalUrl(w.loopUrl) : null,
    },
  }));

  const version = createHash("sha256")
    .update(packs.map((p) => `${p.id}@${p.updatedAt}`).join("\n"))
    .digest("hex")
    .slice(0, 16);
  const etag = `"${version}"`;
  const headers = { ETag: etag, "Cache-Control": "no-cache" };

  // A CDN that compresses the answer may turn the ETag into a weak one (W/"...").
  if (request.headers.get("if-none-match")?.replace(/^W\//, "") === etag) return new Response(null, { status: 304, headers });
  return Response.json({ version, packs }, { headers });
}
