import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { sql } from "@/lib/server/db";
import { EMPTY_SETTINGS, withDefaults, type PublicSiteData, type SiteSettings, type SiteWallpaper } from "@/lib/site";
import type { WallpaperConfig } from "@/lib/motion";

/** Cache tag of everything the landing page shows. Admin changes expire it. */
export const SITE_TAG = "site";

type WallpaperRow = Omit<SiteWallpaper, "bgUrl" | "loopUrl" | "isPrivate" | "minAppVersionCode" | "updatedAt"> & {
  updatedAt: Date;
  imageFileId: string | null;
  depthFileId: string | null;
  thumbFileId: string | null;
  // Missing (undefined) until migration 0002 has run.
  bgUrl?: string | null;
  bgFileId?: string | null;
  loopUrl?: string | null;
  loopFileId?: string | null;
  // Missing (undefined) until migration 0006 has run.
  isPrivate?: boolean;
  // Missing (undefined) until migration 0007 has run.
  minAppVersionCode?: number | null;
};

const toWallpaper = (r: WallpaperRow): SiteWallpaper => ({
  id: r.id,
  title: r.title,
  category: r.category,
  width: r.width,
  height: r.height,
  imageUrl: r.imageUrl,
  depthUrl: r.depthUrl,
  thumbUrl: r.thumbUrl,
  bgUrl: r.bgUrl ?? null,
  loopUrl: r.loopUrl ?? null,
  config: withDefaults(r.config),
  published: r.published,
  featured: r.featured,
  isPrivate: r.isPrivate ?? false,
  sortOrder: r.sortOrder,
  minAppVersionCode: r.minAppVersionCode ?? null,
  updatedAt: r.updatedAt.toISOString(),
});

type SettingsRow = {
  apkUrl: string | null;
  apkVersion: string | null;
  apkSize: string | null;
  updatedAt: Date | null;
  // Missing (undefined) until migration 0003 has run.
  apkVersionCode?: number | null;
  apkReleaseNotes?: string | null;
  apkForceUpdate?: boolean;
  // Missing (undefined) until migration 0004 has run.
  apkSha256?: string | null;
  apkNotBefore?: Date | null;
};

async function readSettings(): Promise<SiteSettings> {
  // select *: works before migrations 0003 and 0004 have added their columns.
  const [row] = await sql<SettingsRow[]>`select * from site_settings where id = 1`;
  if (!row) return EMPTY_SETTINGS;
  return {
    apkUrl: row.apkUrl,
    apkVersion: row.apkVersion,
    apkSize: row.apkSize,
    apkVersionCode: row.apkVersionCode ?? null,
    apkSha256: row.apkSha256 ?? null,
    apkNotBefore: row.apkNotBefore?.toISOString() ?? null,
    apkReleaseNotes: row.apkReleaseNotes ?? null,
    apkForceUpdate: row.apkForceUpdate ?? false,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

/**
 * Published wallpapers + settings for the landing page. Cached until an admin change
 * (revalidateTag(SITE_TAG)), so visitors never wait on the database.
 */
export async function getPublicSiteData(): Promise<PublicSiteData> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const rows = await sql<WallpaperRow[]>`
      select * from wallpapers where published order by sort_order, created_at`;
    const settings = await readSettings();
    // In `npm run dev` a change made from another machine (a teammate's packs:upload) can't
    // expire this cache, so keep it short there: new wallpapers show within a minute.
    if (process.env.NODE_ENV === "development") cacheLife("minutes");
    else cacheLife("max");
    return { wallpapers: rows.map(toWallpaper), settings };
  } catch (e) {
    // Keep the page up (empty gallery) if the database is unreachable during a build.
    // "minutes", not "seconds": a short-lived entry can't be part of the prerendered page and
    // would fail the build. This still retries within minutes.
    console.error("getPublicSiteData:", e);
    cacheLife("minutes");
    return { wallpapers: [], settings: EMPTY_SETTINGS };
  }
}

// ---------- Admin (callers check currentAdmin() first) ----------

export async function listAllWallpapers() {
  const rows = await sql<WallpaperRow[]>`select * from wallpapers order by sort_order, created_at`;
  return rows.map(toWallpaper);
}

export async function getWallpaperRow(id: string) {
  const [row] = await sql<WallpaperRow[]>`select * from wallpapers where id = ${id}`;
  return row ?? null;
}

export async function getWallpaper(id: string) {
  const row = await getWallpaperRow(id);
  return row && toWallpaper(row);
}

export const getSettings = readSettings;

export type NewWallpaper = {
  id: string;
  title: string;
  category: string;
  width: number;
  height: number;
  imageUrl: string;
  depthUrl: string;
  thumbUrl: string;
  imageFileId: string;
  depthFileId: string;
  thumbFileId: string;
  bgUrl: string | null;
  bgFileId: string | null;
  config: WallpaperConfig;
  published: boolean;
};

/** With `unlock` it is a private wallpaper, saved together with its code. */
export async function insertWallpaper(w: NewWallpaper, unlock?: { code: string; requestId: string | null; maxDevices: number }) {
  await sql.begin(async (tx) => {
    const [{ next }] = await tx<{ next: number }[]>`select coalesce(max(sort_order), -1) + 1 as next from wallpapers`;
    await tx`insert into wallpapers ${tx({ ...w, config: tx.json(w.config), sortOrder: next, ...(unlock && { isPrivate: true }) })}`;
    if (unlock) await tx`insert into unlock_codes ${tx({ ...unlock, wallpaperId: w.id })}`;
  });
}

export type WallpaperPatch = Partial<{
  title: string;
  category: string;
  config: WallpaperConfig;
  published: boolean;
  minAppVersionCode: number | null;
}>;

export async function updateWallpaper(id: string, patch: WallpaperPatch) {
  const values: Record<string, unknown> = { ...patch };
  if (patch.config) values.config = sql.json(patch.config);
  const keys = Object.keys(values);
  if (!keys.length) return;
  await sql`update wallpapers set ${sql(values, keys)}, updated_at = now() where id = ${id}`;
}

/** Makes this wallpaper the hero one (only one can be). It is also published. */
export async function setFeatured(id: string) {
  await sql.begin(async (tx) => {
    await tx`update wallpapers set featured = false where featured and id <> ${id}`;
    await tx`update wallpapers set featured = true, published = true, updated_at = now() where id = ${id}`;
  });
}

/** Saves a new order: ids from first to last. */
export async function reorderWallpapers(ids: string[]) {
  await sql.begin(async (tx) => {
    for (const [i, id] of ids.entries()) await tx`update wallpapers set sort_order = ${i} where id = ${id}`;
  });
}

export async function deleteWallpaperRow(id: string) {
  await sql`delete from wallpapers where id = ${id}`;
}

export async function updateSettings(s: Omit<SiteSettings, "updatedAt">) {
  await sql`
    update site_settings set apk_url = ${s.apkUrl}, apk_version = ${s.apkVersion},
      apk_size = ${s.apkSize}, apk_version_code = ${s.apkVersionCode},
      apk_sha256 = ${s.apkSha256}, apk_not_before = ${s.apkNotBefore},
      apk_release_notes = ${s.apkReleaseNotes}, apk_force_update = ${s.apkForceUpdate}, updated_at = now()
    where id = 1`;
}

export async function findAdmin(email: string) {
  const [row] = await sql<{ id: string; email: string; passwordHash: string }[]>`
    select id, email, password_hash from admin_users where email = ${email.toLowerCase()}`;
  return row ?? null;
}

export async function touchAdminLogin(id: string) {
  await sql`update admin_users set last_login_at = now() where id = ${id}`;
}

export async function setAdminPasswordHash(email: string, hash: string) {
  await sql`update admin_users set password_hash = ${hash} where email = ${email.toLowerCase()}`;
}
