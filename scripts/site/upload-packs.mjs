/**
 * Puts the local packs (public/packs/<id>/) on the website: uploads image.webp, depth.png and
 * thumb.webp to ImageKit and adds a row to the `wallpapers` table with the pack's config.json.
 * Also the optional layers index.json lists: bg.webp ("bg": true, the background layer) and
 * loop.mp4 ("loop": true, a video loop).
 *
 *   npm run packs:upload                     every pack that isn't in the database yet
 *   npm run packs:upload -- water-wave       only these packs
 *   npm run packs:upload -- --force          upload again and overwrite the row (title, files, config)
 *   npm run packs:upload -- --layers-only    only add or replace the optional layers of packs already
 *                                            on the site, keeping their config (as tuned in the dashboard)
 *   npm run packs:upload -- --config-only    only replace the config of packs already on the site with
 *                                            their config.json (overwrites what the dashboard saved)
 *
 * The optional layers need their columns: run `npm run db:migrate` once first.
 *
 * New rows are published, in index.json order. After this, the admin dashboard is where
 * wallpapers are tuned, ordered and hidden; config.json in the repo is not read again.
 *
 * When something changed, it then tells the running sites to refresh their landing page
 * cache (POST /api/admin/revalidate): the local dev server (http://localhost:3000) and,
 * if set, NEXT_PUBLIC_SITE_URL. A site that isn't running is skipped.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { SignJWT } from "jose";
import postgres from "postgres";

const ROOT = path.join(import.meta.dirname, "..", "..");
const PACKS = path.join(ROOT, "public", "packs");
const FOLDER = "/auradepth/packs";

const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
if (!privateKey) throw new Error("IMAGEKIT_PRIVATE_KEY is not set (see .env).");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env).");

const args = process.argv.slice(2);
const force = args.includes("--force");
const layersOnly = args.includes("--layers-only");
const configOnly = args.includes("--config-only");

/** Optional files of a pack: the index.json flag, the file, and its columns in `wallpapers`. */
const LAYERS = [
  { flag: "bg", file: "bg.webp", type: "image/webp", url: "bg_url", fileId: "bg_file_id", name: "background layer" },
  { flag: "loop", file: "loop.mp4", type: "video/mp4", url: "loop_url", fileId: "loop_file_id", name: "video loop" },
];
const COLUMNS = LAYERS.flatMap((l) => [l.url, l.fileId]);
const only = args.filter((a) => !a.startsWith("--"));

/** The part of the id before the first dash: cybercity-skyline → cybercity. */
const categoryOf = (id) => id.split("-")[0];

/** Asks each running site to expire its landing page cache, so new wallpapers show at once. */
async function refreshSites() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    console.log("JWT_SECRET is not set: refresh the site cache from the dashboard (any change).");
    return;
  }
  // Same token as an admin login (lib/server/jwt.ts), valid for 5 minutes.
  const token = await new SignJWT({ role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject("packs-upload")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(secret));
  const sites = new Set(["http://localhost:3000", process.env.NEXT_PUBLIC_SITE_URL].filter(Boolean));
  for (const site of sites) {
    try {
      const res = await fetch(new URL("/api/admin/revalidate", site), {
        method: "POST",
        headers: { Cookie: `ad_session=${token}` },
        signal: AbortSignal.timeout(10_000),
      });
      console.log(res.ok ? `refreshed ${site}` : `could not refresh ${site}: ${res.status}`);
    } catch {
      console.log(`skip refresh of ${site} (not running or not reachable)`);
    }
  }
}

async function upload(file, fileName, folder, type) {
  const form = new FormData();
  form.append("file", new Blob([await readFile(file)], { type }), fileName);
  form.append("fileName", fileName);
  form.append("folder", folder);
  // A new name on every upload, so a CDN copy of an older file is never served.
  form.append("useUniqueFileName", "true");
  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${privateKey}:`).toString("base64")}` },
    body: form,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`ImageKit upload of ${fileName} failed: ${res.status} ${body.message ?? ""}`);
  return { url: body.url, fileId: body.fileId };
}

const index = JSON.parse(await readFile(path.join(PACKS, "index.json"), "utf8"));
const sql = postgres(process.env.DATABASE_URL, { ssl: "require", prepare: false });
let changed = 0;
try {
  const existing = new Set((await sql`select id from wallpapers`).map((r) => r.id));
  // The optional layers need migration 0002.
  const [{ n }] = await sql`
    select count(*)::int as n from information_schema.columns
    where table_schema = 'public' and table_name = 'wallpapers' and column_name in ${sql(COLUMNS)}`;
  const canLayers = n === COLUMNS.length;
  if (!canLayers && index.some((p) => LAYERS.some((l) => p[l.flag]))) {
    console.log("The database has no columns for background layers and video loops yet: run npm run db:migrate to upload them too.");
    if (layersOnly) process.exitCode = 1;
  }
  /** Uploads the pack's optional layers: column values, null where it has none (drops a stale one). */
  const uploadLayers = async (pack, dir, folder) => {
    const values = {};
    for (const l of LAYERS) {
      const up = pack[l.flag] ? await upload(path.join(dir, l.file), l.file, folder, l.type) : null;
      values[l.url] = up?.url ?? null;
      values[l.fileId] = up?.fileId ?? null;
    }
    return values;
  };
  const [{ max }] = await sql`select coalesce(max(sort_order), -1) as max from wallpapers`;
  let order = max + 1;

  for (const pack of index) {
    if (only.length && !only.includes(pack.id)) continue;
    const dir = path.join(PACKS, pack.id);
    const folder = `${FOLDER}/${pack.id}`;
    if (configOnly) {
      if (!existing.has(pack.id)) {
        console.log(`skip ${pack.id} (not on the site yet)`);
        continue;
      }
      const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
      await sql`update wallpapers set config = ${sql.json(config)}, updated_at = now() where id = ${pack.id}`;
      console.log(`config for ${pack.id}`);
      changed++;
      continue;
    }
    if (layersOnly) {
      const has = LAYERS.filter((l) => pack[l.flag]);
      if (!canLayers || !has.length || !existing.has(pack.id)) {
        if (canLayers) console.log(`skip ${pack.id} (${has.length ? "not on the site yet" : "no bg.webp or loop.mp4"})`);
        continue;
      }
      const values = await uploadLayers(pack, dir, folder);
      await sql`update wallpapers set ${sql(values)}, updated_at = now() where id = ${pack.id}`;
      console.log(`${has.map((l) => l.name).join(" + ")} for ${pack.id}`);
      changed++;
      continue;
    }
    if (existing.has(pack.id) && !force) {
      console.log(`skip ${pack.id} (already on the site, use --force to replace)`);
      continue;
    }
    const [image, depth, thumb] = await Promise.all([
      upload(path.join(dir, "image.webp"), "image.webp", folder, "image/webp"),
      upload(path.join(dir, "depth.png"), "depth.png", folder, "image/png"),
      upload(path.join(dir, "thumb.webp"), "thumb.webp", folder, "image/webp"),
    ]);
    const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
    const row = {
      id: pack.id,
      title: pack.title,
      category: categoryOf(pack.id),
      width: pack.width,
      height: pack.height,
      image_url: image.url,
      depth_url: depth.url,
      thumb_url: thumb.url,
      image_file_id: image.fileId,
      depth_file_id: depth.fileId,
      thumb_file_id: thumb.fileId,
      config: sql.json(config),
    };
    if (canLayers) Object.assign(row, await uploadLayers(pack, dir, folder));
    await sql`
      insert into wallpapers ${sql({ ...row, published: true, sort_order: order++ })}
      on conflict (id) do update set ${sql(row)}, updated_at = now()`;
    console.log(`${existing.has(pack.id) ? "replaced" : "added"} ${pack.id}`);
    changed++;
  }

  // The first wallpaper becomes the hero one if none is picked yet.
  await sql`
    update wallpapers set featured = true
    where id = (select id from wallpapers order by sort_order, created_at limit 1)
      and not exists (select 1 from wallpapers where featured)`;
} finally {
  await sql.end();
}

if (changed) await refreshSites();
