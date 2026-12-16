/**
 * Puts the local packs (public/packs/<id>/) on the website: uploads image.webp, depth.png and
 * thumb.webp to ImageKit and adds a row to the `wallpapers` table with the pack's config.json.
 *
 *   npm run packs:upload                 every pack that isn't in the database yet
 *   npm run packs:upload -- water-wave   only these packs
 *   npm run packs:upload -- --force      upload again and overwrite the row (title, files, config)
 *
 * New rows are published, in index.json order. After this, the admin dashboard is where
 * wallpapers are tuned, ordered and hidden; config.json in the repo is not read again.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

const ROOT = path.join(import.meta.dirname, "..", "..");
const PACKS = path.join(ROOT, "public", "packs");
const FOLDER = "/auradepth/packs";

const privateKey = process.env.IMAGEKIT_PRIVATE_KEY;
if (!privateKey) throw new Error("IMAGEKIT_PRIVATE_KEY is not set (see .env).");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (see .env).");

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));

/** The part of the id before the first dash: cybercity-skyline → cybercity. */
const categoryOf = (id) => id.split("-")[0];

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
try {
  const existing = new Set((await sql`select id from wallpapers`).map((r) => r.id));
  const [{ max }] = await sql`select coalesce(max(sort_order), -1) as max from wallpapers`;
  let order = max + 1;

  for (const pack of index) {
    if (only.length && !only.includes(pack.id)) continue;
    if (existing.has(pack.id) && !force) {
      console.log(`skip ${pack.id} (already on the site, use --force to replace)`);
      continue;
    }
    const dir = path.join(PACKS, pack.id);
    const folder = `${FOLDER}/${pack.id}`;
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
    await sql`
      insert into wallpapers ${sql({ ...row, published: true, sort_order: order++ })}
      on conflict (id) do update set ${sql(row)}, updated_at = now()`;
    console.log(`${existing.has(pack.id) ? "replaced" : "added"} ${pack.id}`);
  }

  // The first wallpaper becomes the hero one if none is picked yet.
  await sql`
    update wallpapers set featured = true
    where id = (select id from wallpapers order by sort_order, created_at limit 1)
      and not exists (select 1 from wallpapers where featured)`;
} finally {
  await sql.end();
}
