#!/usr/bin/env node
/**
 * Background layer for the parallax: writes /public/packs/<id>/bg.webp, the wallpaper with the
 * edges of near objects painted over by what is (probably) behind them.
 *
 * Why: tilting slides a near object off background the photo doesn't have. Without this file
 * the shader fills that gap by stretching the pixels next to the object (streaks at full tilt).
 * With it, the gap shows bg.webp there instead: real-looking background, so the wallpaper can
 * move further before anything breaks (see BG_MOVEMENT).
 *
 * How: from depth.png, mark every pixel of a near object that a tilt of up to BG_MOVEMENT could
 * slide off its background (the closer to the edge and the bigger the depth step, the sooner),
 * then fill those pixels with LaMa (big-lama, Carve/LaMa-ONNX, Apache-2.0), run locally on the
 * CPU with onnxruntime-node. The first run downloads the model (~210 MB) to .cache/models/lama.
 * Nothing is uploaded anywhere.
 *
 * bg.webp is BG_WIDTH px wide (smaller than the image): only the gaps ever show it.
 *
 * Usage:
 *   npm run bg                      every pack without an up-to-date bg.webp
 *   npm run bg -- --private         customers' wallpapers, in /private/packs
 *   npm run bg -- --only street     only packs whose id contains "street"
 *   npm run bg -- --force           remake bg.webp even if it's newer than image + depth
 *   npm run bg -- --debug <dir>     also write <id>-mask.png (the painted area) to <dir>
 *
 * Run it again after `npm run depth` changes a pack's image or depth map.
 */

import { access, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ort from "onnxruntime-node";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
/** --private: customers' wallpapers, see generate.mjs. */
const PACKS_DIR = process.argv.includes("--private") ? path.join(ROOT, "private", "packs") : path.join(ROOT, "public", "packs");
const MODEL_DIR = path.join(ROOT, ".cache", "models", "lama");
const MODEL_PATH = path.join(MODEL_DIR, "lama_fp32.onnx");
const MODEL_URL = "https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx";
const MODEL_BYTES = 208044816;

/**
 * The largest config "movement" the painted area covers. lib/stretch.ts (BG_MAX_MOVEMENT) uses
 * the same number: a pack with bg.webp may be tuned up to it.
 */
const BG_MOVEMENT = 0.16;
/**
 * How far behind an edge to paint, per unit of depth step, as a share of the image width /
 * height. Sideways: BG_MOVEMENT with room for the spring's overshoot and the unlock zoom.
 * Up/down: the tilt is scaled by config "vertical" (up to ~0.35), plus the unlock zoom.
 */
const REACH_X = BG_MOVEMENT * 1.5;
const REACH_Y = BG_MOVEMENT * 0.35 * 1.5 + 0.03;
/** Depth steps smaller than this (0..1) are slopes, not edges: the shader stretches those a little and that's fine. */
const MIN_STEP = 0.04;
/** Grow the painted area by this many px (at WORK_WIDTH), so the object's soft outline (and loose hair) is painted over too. */
const GROW = 4;
/**
 * The middle of a wide object is never revealed, so the mask leaves it out. But LaMa then sees
 * it (hair, a dress) and paints it outwards into the edge, which the tilt does reveal. So holes
 * in the mask that belong to the object are painted too. A pixel of a hole is, if it's near: its
 * depth is above what HOLE_REACH times the reach finds around it, by more than MIN_STEP. A whole
 * hole is, if it's about as near as the painted ring around it (the inner HOLE_RING px of the
 * ring: a planet's middle, which isn't near at all, but is the planet). A hole that's farther
 * than its ring by more than HOLE_STEP and isn't near (sky through an arch) is what's behind,
 * and stays.
 */
const HOLE_REACH = 4;
const HOLE_RING = 12;
const HOLE_STEP = 0.1;
/** LaMa's input size (this ONNX export is fixed at 512 x 512). */
const TILE = 512;
/** Tiles overlap this much; each later tile repaints most of the overlap with the earlier one's result as context. */
const OVERLAP = 160;
/** The image is painted at this width (one tile wide). */
const WORK_WIDTH = TILE;
/** Width of bg.webp. */
const BG_WIDTH = 720;

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const ONLY = argValue("--only");
const FORCE = args.includes("--force");
const DEBUG_DIR = argValue("--debug");

const exists = (p) => access(p).then(() => true, () => false);

/** bg.webp exists and is newer than the image and depth map it was painted from. */
async function bgUpToDate(dir) {
  const bg = path.join(dir, "bg.webp");
  if (!(await exists(bg))) return false;
  const t = (await stat(bg)).mtimeMs;
  return t > (await stat(path.join(dir, "image.webp"))).mtimeMs && t > (await stat(path.join(dir, "depth.png"))).mtimeMs;
}

async function ensureModel() {
  if ((await exists(MODEL_PATH)) && (await stat(MODEL_PATH)).size === MODEL_BYTES) return;
  await mkdir(MODEL_DIR, { recursive: true });
  console.log(`Downloading LaMa (${(MODEL_BYTES / 1e6).toFixed(0)} MB) to ${path.relative(ROOT, MODEL_PATH)}...`);
  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`Model download failed: ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(MODEL_PATH));
  if ((await stat(MODEL_PATH)).size !== MODEL_BYTES) throw new Error("Model download was cut short: run again.");
}

/**
 * For each pixel, the farthest depth a tilt can bring next to it: the minimum over all pixels q
 * of depth(q) + (distance to q, in units of how far a full depth step slides). Two chamfer
 * passes, so distances are a close approximation of that ellipse.
 */
function reachableDepth(d, w, h, rx, ry) {
  const g = Float32Array.from(d);
  const cx = 1 / rx, cy = 1 / ry, cd = Math.hypot(cx, cy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let v = g[i];
      if (x > 0) v = Math.min(v, g[i - 1] + cx);
      if (y > 0) {
        v = Math.min(v, g[i - w] + cy);
        if (x > 0) v = Math.min(v, g[i - w - 1] + cd);
        if (x < w - 1) v = Math.min(v, g[i - w + 1] + cd);
      }
      g[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      let v = g[i];
      if (x < w - 1) v = Math.min(v, g[i + 1] + cx);
      if (y < h - 1) {
        v = Math.min(v, g[i + w] + cy);
        if (x < w - 1) v = Math.min(v, g[i + w + 1] + cd);
        if (x > 0) v = Math.min(v, g[i + w - 1] + cd);
      }
      g[i] = v;
    }
  }
  return g;
}

/** 1 where a pixel is in a square of radius r around a 1 in `m`. */
function grow(m, w, h, r) {
  const tmp = new Uint8Array(m.length);
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r) && !v; i++) v = m[y * w + i];
      tmp[y * w + x] = v;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r) && !v; j++) v = tmp[j * w + x];
      out[y * w + x] = v;
    }
  return out;
}

/**
 * Adds to `mask` (in place) what of the holes it encloses (unmasked areas not connected to the
 * image border) is part of the object around them (see HOLE_REACH). `far`: reachableDepth at
 * HOLE_REACH times the reach.
 */
function fillNearHoles(mask, d, far, w, h) {
  const n = mask.length;
  const around = (i, f) => {
    const x = i % w;
    if (x > 0) f(i - 1);
    if (x < w - 1) f(i + 1);
    if (i >= w) f(i - w);
    if (i < n - w) f(i + w);
  };
  // Unmasked pixels connected to the border: not a hole.
  const outside = new Uint8Array(n);
  const stack = [];
  const flood = (i) => {
    if (!mask[i] && !outside[i]) {
      outside[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    flood(x);
    flood((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    flood(y * w);
    flood(y * w + w - 1);
  }
  while (stack.length) around(stack.pop(), flood);

  const seen = new Int32Array(n).fill(-1); // last hole that reached the pixel
  let added = 0;
  for (let start = 0, id = 0; start < n; start++) {
    if (mask[start] || outside[start] || seen[start] >= 0) continue;
    // The hole, and its depth.
    const hole = [start];
    seen[start] = id;
    for (let k = 0; k < hole.length; k++)
      around(hole[k], (j) => {
        if (!mask[j] && seen[j] !== id) {
          seen[j] = id;
          hole.push(j);
        }
      });
    let holeDepth = 0;
    for (const i of hole) holeDepth += d[i];
    holeDepth /= hole.length;
    // The ring: masked pixels up to HOLE_RING px from it; its depth is the upper quartile
    // (its outer edge, where the mask was grown, is still the background's depth).
    const levels = new Uint32Array(256);
    let ring = 0;
    let frontier = hole;
    for (let step = 0; step < HOLE_RING && frontier.length; step++) {
      const next = [];
      for (const i of frontier)
        around(i, (j) => {
          if (mask[j] && seen[j] !== id) {
            seen[j] = id;
            next.push(j);
            levels[Math.round(d[j] * 255)]++;
            ring++;
          }
        });
      frontier = next;
    }
    let level = 0;
    for (let count = 0; level < 255 && count + levels[level] <= ring * 0.75; level++) count += levels[level];
    const whole = ring > 0 && holeDepth > level / 255 - HOLE_STEP;
    for (const i of hole)
      if (whole || d[i] - far[i] > MIN_STEP) {
        mask[i] = 1;
        added++;
      }
    id++;
  }
  return added;
}

/** Fills the masked pixels of `rgb` (0..1, w x h, interleaved) in place, tile by tile from the top. */
async function inpaint(session, rgb, mask, w, h) {
  const rows = h <= TILE ? [0] : [];
  if (h > TILE) {
    const n = Math.ceil((h - TILE) / (TILE - OVERLAP)) + 1;
    for (let i = 0; i < n; i++) rows.push(Math.round((i * (h - TILE)) / (n - 1)));
  }
  const th = Math.min(TILE, h);
  let runs = 0;
  for (const [ti, top] of rows.entries()) {
    let any = false;
    for (let i = top * w; i < (top + th) * w && !any; i++) any = mask[i] === 1;
    if (!any) continue;
    const img = new Float32Array(3 * TILE * TILE);
    const msk = new Float32Array(TILE * TILE);
    for (let y = 0; y < th; y++)
      for (let x = 0; x < w; x++) {
        const s = (top + y) * w + x, t = y * TILE + x;
        const m = mask[s];
        msk[t] = m;
        for (let c = 0; c < 3; c++) img[c * TILE * TILE + t] = m ? 0 : rgb[s * 3 + c];
      }
    const out = await session.run({
      image: new ort.Tensor("float32", img, [1, 3, TILE, TILE]),
      mask: new ort.Tensor("float32", msk, [1, 1, TILE, TILE]),
    });
    runs++;
    const o = out.output.data; // 0..255
    // Keep this tile's paint down to a little way into the next tile; the next tile repaints
    // the rest of the overlap, continuing from what's kept.
    const next = rows[ti + 1];
    const keepTo = next === undefined ? top + th : next + Math.round(OVERLAP / 3);
    for (let y = 0; y < th && top + y < keepTo; y++)
      for (let x = 0; x < w; x++) {
        const s = (top + y) * w + x, t = y * TILE + x;
        if (!mask[s]) continue;
        for (let c = 0; c < 3; c++) rgb[s * 3 + c] = Math.min(1, Math.max(0, o[c * TILE * TILE + t] / 255));
        mask[s] = 0;
      }
  }
  return runs;
}

/**
 * A hovering car (config "hover") is drawn as its own layer, smaller on narrow screens, so all of it has to
 * go from the background: its soft outline and shadow (HOVER_GROW px more), and the light its thrusters (the
 * first three of config "carLights") throw on the air below them.
 */
const HOVER_GROW = 8;
const THRUSTER_GLOW = { x: 0.12, y: 0.05, down: 0.012 }; // radii and offset, as shares of the image
function maskHoverCar(mask, w, h, config) {
  const [x0, y0, x1, y1] = config.carArea;
  const grown = grow(mask, w, h, HOVER_GROW);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w, v = (y + 0.5) / h;
      const inBox = u > x0 - 0.02 && u < x1 + 0.02 && v > y0 && v < y1 + 0.02;
      let on = inBox && grown[y * w + x];
      for (let i = 0; i < 3; i++) {
        const dx = (u - config.carLights[i * 2]) / THRUSTER_GLOW.x;
        const dy = (v - config.carLights[i * 2 + 1] - THRUSTER_GLOW.down) / THRUSTER_GLOW.y;
        on ||= dx * dx + dy * dy < 1;
      }
      if (on) mask[y * w + x] = 1;
    }
}

async function makeBackground(session, id) {
  const dir = path.join(PACKS_DIR, id);
  const imagePath = path.join(dir, "image.webp");
  const depthPath = path.join(dir, "depth.png");
  const bgPath = path.join(dir, "bg.webp");
  if (!FORCE && (await bgUpToDate(dir))) {
    console.log(`  ${id}  up to date (--force to remake)`);
    return;
  }
  const started = Date.now();
  // Read from buffers: sharp keeps files it opened locked on Windows.
  const imageBuf = await readFile(imagePath);
  const { width: W, height: H } = await sharp(imageBuf).metadata();
  const w = Math.min(WORK_WIDTH, W);
  const h = Math.round((H * w) / W);

  const work = await sharp(imageBuf).removeAlpha().resize(w, h).raw().toBuffer();
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = work[i] / 255;
  const depthRaw = await sharp(await readFile(depthPath)).greyscale().resize(w, h).raw().toBuffer();
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = depthRaw[i] / 255;

  // Paint where something farther can slide into view: depth above the reachable depth.
  const far = reachableDepth(d, w, h, REACH_X * w, REACH_Y * h);
  let mask = new Uint8Array(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = d[i] - far[i] > MIN_STEP ? 1 : 0;
  mask = grow(mask, w, h, GROW);
  fillNearHoles(mask, d, reachableDepth(d, w, h, REACH_X * HOLE_REACH * w, REACH_Y * HOLE_REACH * h), w, h);
  const config = JSON.parse(await readFile(path.join(dir, "config.json"), "utf8").catch(() => "{}"));
  if (config.hover > 0) maskHoverCar(mask, w, h, config);
  let painted = 0;
  for (const m of mask) painted += m;
  const maskImg = Buffer.from(mask.map((m) => m * 255));

  const runs = painted ? await inpaint(session, rgb, Uint8Array.from(mask), w, h) : 0;

  // bg.webp: the image, and the painting where the mask is (feathered a little).
  const bw = Math.min(BG_WIDTH, W);
  const bh = Math.round((H * bw) / W);
  const base = await sharp(imageBuf).removeAlpha().resize(bw, bh).raw().toBuffer();
  const paintBuf = Buffer.from(rgb.map((v) => Math.round(v * 255)));
  const paint = await sharp(paintBuf, { raw: { width: w, height: h, channels: 3 } }).resize(bw, bh).raw().toBuffer();
  const alpha = await sharp(maskImg, { raw: { width: w, height: h, channels: 1 } })
    .resize(bw, bh, { kernel: "linear" })
    .blur(1)
    .greyscale() // one channel out (sharp otherwise converts to RGB)
    .raw()
    .toBuffer();
  const out = Buffer.alloc(bw * bh * 3);
  for (let i = 0; i < bw * bh; i++) {
    const a = alpha[i] / 255;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(base[i * 3 + c] * (1 - a) + paint[i * 3 + c] * a);
  }
  await writeFile(bgPath, await sharp(out, { raw: { width: bw, height: bh, channels: 3 } }).webp({ quality: 85 }).toBuffer());

  if (DEBUG_DIR) {
    await mkdir(DEBUG_DIR, { recursive: true });
    await sharp(maskImg, { raw: { width: w, height: h, channels: 1 } }).png().toFile(path.join(DEBUG_DIR, `${id}-mask.png`));
  }
  const share = ((painted / mask.length) * 100).toFixed(1);
  console.log(`  ${id}  painted ${share}% (${runs} tile${runs === 1 ? "" : "s"})  ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

async function main() {
  const index = JSON.parse(await readFile(path.join(PACKS_DIR, "index.json"), "utf8"));
  const ids = index.map((p) => p.id).filter((id) => !ONLY || id.includes(ONLY));
  if (!ids.length) {
    console.error(ONLY ? `No pack matches "${ONLY}".` : "No packs. Run npm run depth first.");
    process.exit(1);
  }
  await ensureModel();
  console.log("Loading LaMa...");
  const session = await ort.InferenceSession.create(MODEL_PATH, { executionProviders: ["cpu"] });
  for (const id of ids) await makeBackground(session, id);
  // The index tells the preview (and the uploads) which packs have a background layer.
  // Re-read it: `npm run depth` may have rewritten it while this ran.
  const fresh = JSON.parse(await readFile(path.join(PACKS_DIR, "index.json"), "utf8"));
  for (const p of fresh) {
    if (await bgUpToDate(path.join(PACKS_DIR, p.id))) p.bg = true;
    else delete p.bg;
    // And which have a video loop (VIDEO_LOOPS.md).
    if (await exists(path.join(PACKS_DIR, p.id, "loop.mp4"))) p.loop = true;
    else delete p.loop;
  }
  await writeFile(path.join(PACKS_DIR, "index.json"), JSON.stringify(fresh, null, 2) + "\n");
  console.log("Done. Each pack's bg.webp is next to its image.webp.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
