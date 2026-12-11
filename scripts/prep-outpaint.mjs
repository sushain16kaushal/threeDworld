/**
 * Prepares packs for outpainting to the 1024 × 2048 spec (IMAGE_SPEC.md): places each image on
 * a 1024 × 2048 canvas so that its subject lands inside the safe zone, as large as it can be,
 * and writes what an AI outpainting tool needs to fill the rest.
 *
 *   npm run prep:outpaint                      every pack
 *   npm run prep:outpaint -- --only hovercar   only packs whose id contains "hovercar"
 *
 * Output, in outpaint/<id>/ (git-ignored):
 *   canvas.png  the image on the canvas, transparent where the tool should paint
 *   mask.png    white = paint here, black = keep (for tools that take a mask)
 *   guide.png   the canvas with the safe zone (green) and the subject (violet) drawn on it
 *
 * Then: outpaint canvas.png, save the result over images/<id>.png (1024 × 2048) and run
 * `npm run depth -- --only <id>`. The image's size changed, so the pack's subject is detected again.
 */
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { NO_SUBJECT_AREA, detectSubject, safeZone } from "../lib/crop.ts";
import { DEFAULT_CONFIG } from "../lib/motion.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const PACKS = path.join(ROOT, "public", "packs");
const OUT = path.join(ROOT, "outpaint");
const W = 1024;
const H = 2048;
/** Keep the subject this far (share of the canvas) inside the safe zone: a little air. */
const AIR = 0.02;
/** Don't enlarge the original more than this: more gets blurry. */
const MAX_UPSCALE = 1.25;

const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : undefined;

const packs = JSON.parse(await readFile(path.join(PACKS, "index.json"), "utf8")).filter(
  (p) => !only || p.id.includes(only),
);
if (!packs.length) {
  console.log("No packs found.");
  process.exit(0);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

for (const pack of packs) {
  const dir = path.join(PACKS, pack.id);
  let saved = {};
  try {
    saved = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8"));
  } catch {
    // defaults
  }
  const config = { ...DEFAULT_CONFIG, ...saved };

  // The subject from config.json (maybe drawn by hand), else detected now.
  let subject = saved.subject;
  if (!subject) {
    const d = await sharp(path.join(dir, "depth.png")).greyscale().raw().toBuffer({ resolveWithObject: true });
    subject = detectSubject(d.data, d.info.width, d.info.height);
  }
  const [sx0, sy0, sx1, sy1] = subject;
  const noSubject = (sx1 - sx0) * (sy1 - sy0) >= NO_SUBJECT_AREA;

  // The safe zone on the new canvas, with the image filling the screen (fit cover, centred).
  const zone = safeZone(W / H, { ...config, fit: "cover", focusX: 0.5, focusY: 0.5 });
  const zx0 = (zone.x + AIR) * W, zx1 = (zone.x + zone.w - AIR) * W;
  const zy0 = (zone.y + AIR) * H, zy1 = (zone.y + zone.h - AIR) * H;

  // Largest scale that keeps the subject inside, then the position closest to centred.
  const w0 = pack.width, h0 = pack.height;
  const scale = Math.min((zx1 - zx0) / ((sx1 - sx0) * w0), (zy1 - zy0) / ((sy1 - sy0) * h0), MAX_UPSCALE);
  const iw = Math.round(w0 * scale), ih = Math.round(h0 * scale);
  const place = (size, canvas, s0, s1, z0, z1) => {
    const lo = z1 - s1 * size; // subject's far edge at the zone's far edge
    const hi = z0 - s0 * size; // subject's near edge at the zone's near edge
    return Math.round(clamp((canvas - size) / 2, Math.min(lo, hi), Math.max(lo, hi)));
  };
  const ox = place(iw, W, sx0, sx1, zx0, zx1);
  const oy = place(ih, H, sy0, sy1, zy0, zy1);

  // The part of the scaled image that lands on the canvas.
  const left = Math.max(0, -ox), top = Math.max(0, -oy);
  const width = Math.min(iw, W - ox) - left, height = Math.min(ih, H - oy) - top;
  const placed = await sharp(path.join(dir, "image.webp"))
    .resize(iw, ih)
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
  const at = { left: Math.max(0, ox), top: Math.max(0, oy) };

  const out = path.join(OUT, pack.id);
  await mkdir(out, { recursive: true });
  const blank = (rgba) => sharp({ create: { width: W, height: H, channels: 4, background: rgba } });
  await blank({ r: 0, g: 0, b: 0, alpha: 0 }).composite([{ input: placed, ...at }]).png().toFile(path.join(out, "canvas.png"));
  const keep = await sharp({ create: { width, height, channels: 3, background: "#000" } }).png().toBuffer();
  await blank({ r: 255, g: 255, b: 255, alpha: 1 }).composite([{ input: keep, ...at }]).flatten().png().toFile(path.join(out, "mask.png"));

  const box = (x0, y0, x1, y1, color) =>
    `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="${color}" stroke-width="6"/>`;
  const guide = `<svg width="${W}" height="${H}">${box(zone.x * W, zone.y * H, (zone.x + zone.w) * W, (zone.y + zone.h) * H, "#34d399")}${box(
    ox + sx0 * iw, oy + sy0 * ih, ox + sx1 * iw, oy + sy1 * ih, "#a78bfa")}</svg>`;
  await blank({ r: 40, g: 40, b: 40, alpha: 1 })
    .composite([{ input: placed, ...at }, { input: Buffer.from(guide), left: 0, top: 0 }])
    .png()
    .toFile(path.join(out, "guide.png"));

  const fill = 1 - (width * height) / (W * H);
  const note = noSubject ? " · no single subject: outpainting is optional, fit cover already works" : "";
  console.log(
    `  ${pack.id.padEnd(22)} scale ${scale.toFixed(2)} · to paint: ${Math.round(fill * 100)}% of the canvas${note}`,
  );
}
console.log(`\nWritten to ${path.relative(ROOT, OUT)}/. Outpaint canvas.png, save it as images/<id>.png, then npm run depth -- --only <id>.`);
