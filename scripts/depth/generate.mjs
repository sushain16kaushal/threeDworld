#!/usr/bin/env node
/**
 * Batch depth-map generator for 3D depth wallpapers.
 *
 * Reads every image in /images and writes one pack per image to
 * /public/packs/<name>/:
 *
 *   image.webp   the wallpaper (same resolution as the source image)
 *   depth.png    8-bit grayscale depth map, same resolution (white = near, black = far)
 *   config.json  default shader settings (created once, never overwritten), except "subject":
 *                the box around the near objects, detected from the depth map. Written for a new
 *                pack, and again when the image's size changes (e.g. after outpainting it).
 *   thumb.webp   small thumbnail for the preview's wallpaper switcher (preview only)
 *
 * Then run `npm run bg` for each pack's background layer (bg.webp): remaking the image or depth
 * map here makes the old one stale, and the index stops listing it until it's remade.
 *
 * It also writes /public/packs/index.json, the list of packs the preview shows.
 *
 * Model: Depth Anything V2 Small (onnx-community/depth-anything-v2-small),
 * run locally with transformers.js. The first run downloads it (~100 MB) to .cache/models.
 *
 * Usage:
 *   npm run depth                     all images
 *   npm run depth -- --only street    only images whose name contains "street"
 *   npm run depth -- --dilate 5       grow near objects' edges by 5 px (default 3, 0 = off)
 *   npm run depth -- --blur 2         depth smoothing after that (Gaussian sigma in px, default 1, 0 = off)
 *   npm run depth -- --far-lift 0.08  push a far skyline this much nearer than the sky, when the model
 *                                     sees both as equally far (fireworks and snow then go behind it)
 *   npm run depth -- --private        customers' wallpapers: /private/images to /private/packs (never public)
 *   npm run depth -- --reset-config   also overwrite existing config.json with the defaults
 */

import { readdir, mkdir, readFile, writeFile, access, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pipeline, env, RawImage } from "@huggingface/transformers";
import { NO_SUBJECT_AREA, detectSubject } from "../../lib/crop.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/** --private: customers' wallpapers stay in /private (not in git, not served, not exported to Android). */
const PRIVATE = process.argv.includes("--private");
const IMAGES_DIR = PRIVATE ? path.join(ROOT, "private", "images") : path.join(ROOT, "images");
const PACKS_DIR = PRIVATE ? path.join(ROOT, "private", "packs") : path.join(ROOT, "public", "packs");
const MODEL_ID = "onnx-community/depth-anything-v2-small";
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp"]);

/** Defaults written to a new config.json. Same keys as WallpaperConfig in lib/motion.ts. */
const DEFAULT_CONFIG = {
  movement: 0.07,
  zoom: 1.09,
  smoothing: 0.1,
  spring: 0,
  autoSway: true,
  vertical: 0.2,
  sensitivity: 1.5,
  focusDepth: 0.5,
  dof: 0,
  sheen: 0.5,
  glow: 0.4,
  fog: 0.4,
  rain: 0,
  surf: 0,
  sparkle: 0,
  leaves: 0,
  fireflies: 0,
  stars: 0,
  light: 0,
  ripple: 0,
  dust: 0,
  drift: 0,
  spin: 0,
  spinArea: [0.2, 0.3, 0.8, 0.45],
  spinAngle: 0,
  fall: 0,
  fallArea: [0.4, 0.4, 0.6, 0.7],
  flicker: 0,
  traffic: 0,
  flare: 0,
  flareAt: [0.5, 0.2],
  glass: 0,
  glassArea: [0, 0, 1, 1],
  wind: 0,
  windArea: [0.3, 0.3, 0.7, 0.7],
  petals: 0,
  snow: 0,
  snowFront: 1,
  frost: 0,
  frostArea: [0, 0, 1, 1],
  fireworks: 0,
  midnight: 0,
  clock: 0,
  clockArea: [0.35, 0.45, 0.65, 0.6],
  mist: 0,
  mistArea: [0, 0.4, 1, 1],
  drone: 0,
  overcharge: 0,
  powerArea: [0, 0.2, 1, 1],
  lantern: 0,
  lanternArea: [0.35, 0.3, 0.65, 0.5],
  puddles: 0,
  puddleArea: [0, 0.6, 1, 1],
  hover: 0,
  carArea: [0.1, 0.4, 0.9, 0.7],
  carLights: [0.2, 0.65, 0.5, 0.7, 0.8, 0.65, 0.4, 0.6, 0.7, 0.6],
  engine: 0,
  boost: 0,
  paint: 0,
  tapRipple: 0,
  tapRippleFlat: 0.5,
  petalBurst: 0,
  neonPulse: 0,
  sparks: 0,
  gravity: 0,
  steam: 0,
  steamArea: [0, 0, 1, 1],
  haze: 0,
  hazeArea: [0, 0.3, 1, 1],
  trail: 0,
  touchGlow: 0,
  wake: 0,
  dayNight: 0,
  timeStop: 0,
  skyLanterns: 0,
  starHeart: 0,
  heartAt: [0.5, 0.27],
  villageLights: 0,
  treeAt: [0.7, 0.65],
  lakeArea: [0, 0.7, 1, 0.9],
  countdown: 0,
  blizzard: 0,
  sleigh: 0,
  smoke: 0,
  smokeAt: [0.5, 0.5],
  bioTrail: 0,
  moonGlow: 0,
  waveSurge: 0,
  dolphin: 0,
  bloodMoon: 0,
  starRain: 0,
  curlAt: [0.45, 0.44],
  crestAt: [0.6, 0.4],
  accretion: 0,
  infall: 0,
  jets: 0,
  holeArea: [0.35, 0.4, 0.65, 0.57],
  cockpit: 0,
  radarArea: [0.4, 0.85, 0.6, 0.96],
  stormAt: [0.6, 0.6],
  warp: 0,
  cityLights: 0,
  globeArea: [0.2, 0.33, 0.8, 0.67],
  homeAt: [0.5, 0.45],
  nightLights: 0,
  planetGlow: 0,
  supernova: 0,
  planetBig: [0.3, 0.45, 0.7, 0.7],
  planetMid: [0.4, 0.35, 0.6, 0.45],
  planetSmall: [0.45, 0.3, 0.55, 0.34],
  crystalBreath: 0,
  crystalPulse: 0,
  aurora: 0,
  crystalAt: [0.5, 0.35],
  ringFlow: 0,
  ringPulse: 0,
  ringSize: 2,
  meteors: 0,
  visorAt: [0.5, 0.5],
  horizon: 0.5,
  wipeDepth: 0.65,
  wipeRefreezeSec: 9,
  wipeRadius: 0.075,
  burstDepth: 0.02,
  burstRiseSec: 0.7,
  burstLifeSec: 2.4,
  burstChargeMs: 1500,
  touchDepth: 0.5,
  unlockZoom: 0.1,
  focusX: 0.5,
  focusY: 0.5,
  fit: "smart",
  subject: [0, 0, 1, 1],
};

// ---- CLI args ---------------------------------------------------------------
const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const DILATE = Number(argValue("--dilate") ?? 3);
const BLUR = Number(argValue("--blur") ?? 1);
const FAR_LIFT = Number(argValue("--far-lift") ?? 0);
const ONLY = argValue("--only");
const RESET_CONFIG = args.includes("--reset-config");

if (!Number.isFinite(BLUR) || BLUR < 0 || !Number.isInteger(DILATE) || DILATE < 0) {
  console.error("--blur must be a number >= 0 and --dilate a whole number >= 0");
  process.exit(1);
}

if (!(FAR_LIFT >= 0 && FAR_LIFT <= 0.3)) {
  console.error("--far-lift must be a number from 0 to 0.3");
  process.exit(1);
}

// ---- helpers ----------------------------------------------------------------

/**
 * Grows bright (near) regions by `radius` px: each pixel takes the max of its square
 * neighbourhood. Moves each near/far edge a few px out into the background, so a
 * background strip right next to an object moves with the object when tilted.
 * Without this, those pixels tear away and the object's edge shows twice.
 */
function dilate(src, width, height, radius) {
  if (radius <= 0) return src;
  const tmp = new Uint8Array(src.length);
  const out = new Uint8Array(src.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let m = 0;
      for (let i = Math.max(0, x - radius); i <= Math.min(width - 1, x + radius); i++) m = Math.max(m, src[row + i]);
      tmp[row + x] = m;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let m = 0;
      for (let j = Math.max(0, y - radius); j <= Math.min(height - 1, y + radius); j++) m = Math.max(m, tmp[j * width + x]);
      out[y * width + x] = m;
    }
  }
  return out;
}

/**
 * Everything that isn't quite the sky (depth 0) moves up by `lift` (0..1), the rest squeezes in
 * above it. The order of depths stays the same.
 */
function liftFar(src, lift) {
  if (lift <= 0) return src;
  const lut = Uint8Array.from({ length: 256 }, (_, v) => {
    const t = Math.min(1, Math.max(0, v - 1) / 2); // levels 0-1 = sky, 3 and up = something
    return Math.round(lift * 255 * t + v * (1 - lift));
  });
  return src.map((v) => lut[v]);
}

const exists = (p) => access(p).then(() => true, () => false);

/** bg.webp exists and is newer than the image and depth map it was painted from. */
async function bgUpToDate(dir) {
  const bg = path.join(dir, "bg.webp");
  if (!(await exists(bg))) return false;
  const t = (await stat(bg)).mtimeMs;
  return t > (await stat(path.join(dir, "image.webp"))).mtimeMs && t > (await stat(path.join(dir, "depth.png"))).mtimeMs;
}

/** "cybercity-hovercar" -> "Cybercity Hovercar" */
const toTitle = (id) => id.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** "Neon City (v2).png" -> "neon-city-v2" */
const toId = (file) =>
  path
    .parse(file)
    .name.toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// ---- main -------------------------------------------------------------------
async function main() {
  if (!(await exists(IMAGES_DIR))) {
    console.error(`No images folder found at ${IMAGES_DIR}`);
    process.exit(1);
  }

  const files = (await readdir(IMAGES_DIR))
    .filter((f) => IMAGE_EXT.has(path.extname(f).toLowerCase()))
    .sort();
  const selected = ONLY ? files.filter((f) => toId(f).includes(ONLY.toLowerCase())) : files;

  if (selected.length === 0) {
    console.error(ONLY ? `No image matches "${ONLY}".` : "No images in /images.");
    process.exit(1);
  }

  env.cacheDir = path.join(ROOT, ".cache", "models");
  console.log(`Loading ${MODEL_ID} (first run downloads it)...`);
  const estimateDepth = await pipeline("depth-estimation", MODEL_ID, { dtype: "fp32" });

  for (const file of selected) {
    const id = toId(file);
    const src = path.join(IMAGES_DIR, file);
    const outDir = path.join(PACKS_DIR, id);
    await mkdir(outDir, { recursive: true });

    const started = Date.now();
    const imagePath = path.join(outDir, "image.webp");
    // Read from a buffer: sharp keeps a file it opened locked on Windows, so writing it again would fail.
    const oldSize = (await exists(imagePath)) ? await sharp(await readFile(imagePath)).metadata() : null;

    // Decode once with sharp (handles PNG/JPG/WebP and EXIF rotation), drop alpha.
    const { data, info } = await sharp(src)
      .rotate()
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = info;

    // Depth Anything predicts relative inverse depth: higher = nearer.
    // The pipeline rescales it to the input size and normalizes it to 0..255,
    // so white = near and black = far, as the shader expects.
    const { depth } = await estimateDepth(new RawImage(data, width, height, 3));

    const grown = dilate(liftFar(depth.data, FAR_LIFT), depth.width, depth.height, DILATE);
    let depthImg = sharp(Buffer.from(grown), {
      raw: { width: depth.width, height: depth.height, channels: 1 },
    });
    if (BLUR > 0) depthImg = depthImg.blur(Math.max(0.3, BLUR)); // sharp's minimum sigma is 0.3
    await depthImg.png({ compressionLevel: 9 }).toFile(path.join(outDir, "depth.png"));

    await sharp(src).rotate().webp({ quality: 92 }).toFile(imagePath);
    await sharp(src).rotate().resize({ width: 180 }).webp({ quality: 75 }).toFile(path.join(outDir, "thumb.webp"));

    // The subject box comes from the final depth map, as the preview and shader see it.
    const final = await sharp(path.join(outDir, "depth.png")).greyscale().raw().toBuffer({ resolveWithObject: true });
    const subject = detectSubject(final.data, final.info.width, final.info.height);
    // No single subject (rain on glass, a texture): fill the screen instead of zooming out.
    const fit = (subject[2] - subject[0]) * (subject[3] - subject[1]) >= NO_SUBJECT_AREA ? "cover" : "smart";

    const configPath = path.join(outDir, "config.json");
    const sizeChanged = oldSize && (oldSize.width !== width || oldSize.height !== height);
    if (RESET_CONFIG || !(await exists(configPath))) {
      await writeFile(configPath, JSON.stringify({ ...DEFAULT_CONFIG, fit, subject }, null, 2) + "\n");
    } else {
      const config = JSON.parse(await readFile(configPath, "utf8"));
      if (!config.subject || sizeChanged) {
        config.subject = subject;
        config.fit = fit;
        await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
        console.log(`  ${id}  subject ${subject.join(", ")}${sizeChanged ? " (image size changed)" : ""}`);
      }
    }

    console.log(`  ${id}  ${width}x${height}  ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }

  await writeIndex();
  console.log(`Done. Packs are in ${path.relative(ROOT, PACKS_DIR)}/`);
}

/** Lists every pack folder that has the required files, so the preview can show them. */
async function writeIndex() {
  const entries = await readdir(PACKS_DIR, { withFileTypes: true });
  const packs = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const dir = path.join(PACKS_DIR, e.name);
    const required = ["image.webp", "depth.png", "config.json"];
    const ok = await Promise.all(required.map((f) => exists(path.join(dir, f))));
    if (!ok.every(Boolean)) continue;
    const { width, height } = await sharp(path.join(dir, "image.webp")).metadata();
    const pack = { id: e.name, title: toTitle(e.name), width, height };
    // The background layer (npm run bg): stale once the image or depth map is remade.
    if (await bgUpToDate(dir)) pack.bg = true;
    // A video loop (VIDEO_LOOPS.md), made outside this repo and put in the pack folder.
    if (await exists(path.join(dir, "loop.mp4"))) pack.loop = true;
    packs.push(pack);
  }
  packs.sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(path.join(PACKS_DIR, "index.json"), JSON.stringify(packs, null, 2) + "\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
