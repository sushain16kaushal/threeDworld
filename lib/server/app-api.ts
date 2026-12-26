import "server-only";
import { createHash } from "node:crypto";
import { originalUrl, type PublicSiteData, type SiteSettings, type SiteWallpaper } from "@/lib/site";

/** What the public endpoints of the Android app share: /api/sync-state, /api/packs, /api/shader, /api/app-update, /api/unlock. */

export const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

/** A wallpaper as the app gets it. Files are the exact uploads (originalUrl): a re-encoded depth map breaks the parallax. */
export const toPack = (w: SiteWallpaper) => ({
  id: w.id,
  title: w.title,
  category: w.category,
  width: w.width,
  height: w.height,
  updatedAt: w.updatedAt,
  // Left out when null, so the packsVersion of a list without any stays what it was.
  ...(w.minAppVersionCode != null && { minAppVersionCode: w.minAppVersionCode }),
  files: {
    image: originalUrl(w.imageUrl),
    depth: originalUrl(w.depthUrl),
    thumb: originalUrl(w.thumbUrl),
    bg: w.bgUrl ? originalUrl(w.bgUrl) : null,
    loop: w.loopUrl ? originalUrl(w.loopUrl) : null,
  },
  config: w.config,
});

/**
 * The published wallpapers as packs, in display order, and their version: a hash of the whole
 * list, so any publish, edit, reorder, hide or delete changes it (the newest updatedAt alone
 * would miss a delete or a reorder).
 */
export function packsPayload({ wallpapers }: PublicSiteData) {
  const packs = wallpapers.map(toPack);
  return { version: hash(JSON.stringify(packs)), packs };
}

/** The published app release, or null until the link, version code and SHA-256 are all set. */
export function appRelease(s: SiteSettings) {
  if (!s.apkUrl || !s.apkVersionCode || !s.apkSha256 || !s.apkNotBefore) return null;
  return {
    versionCode: s.apkVersionCode,
    versionName: s.apkVersion,
    apkUrl: s.apkUrl,
    apkSize: s.apkSize,
    apkSha256: s.apkSha256,
    notBefore: s.apkNotBefore,
    releaseNotes: s.apkReleaseNotes,
    forceUpdate: s.apkForceUpdate,
  };
}

/**
 * The hero wallpaper is always published, so an empty list means the database was unreachable.
 * The endpoints must say so, or the app could take it as "every wallpaper was removed".
 */
export const isUnavailable = (data: PublicSiteData) => data.wallpapers.length === 0;

export const unavailable = () =>
  Response.json({ error: "Temporarily unavailable." }, { status: 500, headers: { "Cache-Control": "no-store" } });

/** JSON with an ETag, or an empty 304 when the request already has this version. */
export function jsonWithEtag(request: Request, body: unknown, version = hash(JSON.stringify(body))) {
  const etag = `"${version}"`;
  const headers = { ETag: etag, "Cache-Control": "no-cache" };
  // A CDN that compresses the answer may turn the ETag into a weak one (W/"...").
  const known = (request.headers.get("if-none-match") ?? "").split(",").map((t) => t.trim().replace(/^W\//, ""));
  if (known.includes(etag) || known.includes("*")) return new Response(null, { status: 304, headers });
  return Response.json(body, { headers });
}
