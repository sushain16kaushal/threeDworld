#!/usr/bin/env node
/**
 * Thin strands of hair: the depth model misses the finest ones or leaves them in pieces, so they stay
 * with the sky while the hair moves with the tilt, and look torn off. This finds the dark strands in
 * front of a bright sky, gives them the hair's own depth, and paints what's left of them out of bg.webp.
 *
 *   npm run strands                every pack below
 *   npm run strands -- sakura      only packs whose id contains "sakura"
 *
 * Run it again after `npm run depth` or `npm run bg` remade a pack's files: they undo it. A pack whose
 * strands are already joined is left alone. Plain image processing (sharp), no model.
 */
import path from "node:path";
import { rename } from "node:fs/promises";
import sharp from "sharp";

sharp.cache(false); // or it keeps the files open, and Windows won't replace them

const PACKS_DIR = path.resolve(import.meta.dirname, "../../public/packs");

/** Where the loose hair is, [x0, y0, x1, y1] (0..1, top-left origin): only sky behind it, no other dark things. */
const PACKS = {
  "anime-sakura": [0.24, 0.25, 0.6, 0.478],
};

/** Nearer than this (0..1) is the figure, not the sky. */
const NEAR = 0.2;
/** Depth (0..255) of the figure proper, not of the soft ramp at its edge. */
const BODY = 90;
/** A strand is darker than the sky around it by this much (0..1). */
const DARKER = 0.055;
/** Pieces of strand this close (px) to the hair, or to a piece that is, belong to it. */
const JOIN = 11;
/** Sky gaps between strands narrower than twice this (px) move with the hair: no slivers of sky tearing in between. */
const CLOSE = 13;
/** Depth reaches this far (px) past a strand, like the dilation in generate.mjs, so its soft outline moves with it. */
const GROW = 4;
/** Fewer loose px than this: it's been done already, and again would only make the outline fatter. */
const DONE = 50;

/** Every pixel within `r` px (a square, in two passes) of a set one. */
function dilate(mask, w, h, r) {
  const pass = (src, step, n, lines, lineStep) => {
    const out = new Uint8Array(src.length);
    for (let l = 0; l < lines; l++) {
      let last = -Infinity;
      for (let i = 0; i < n; i++) {
        const p = l * lineStep + i * step;
        if (src[p]) last = i;
        if (i - last <= r) out[p] = 1;
      }
      last = Infinity;
      for (let i = n - 1; i >= 0; i--) {
        const p = l * lineStep + i * step;
        if (src[p]) last = i;
        if (last - i <= r) out[p] = 1;
      }
    }
    return out;
  };
  return pass(pass(mask, 1, w, h, w), w, h, w, 1);
}
const invert = (m) => m.map((v) => 1 - v);

/** Box blur of `src` that only counts pixels with weight, so the masked ones are filled from around them. */
function fillFrom(src, weight, w, h, r) {
  const sums = (f) => {
    const s = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++)
      for (let x = 0, row = 0; x < w; x++) {
        row += f(y * w + x);
        s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + row;
      }
    return s;
  };
  const a = sums((i) => src[i] * weight[i]);
  const b = sums((i) => weight[i]);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [x0, y0, x1, y1] = [Math.max(0, x - r), Math.max(0, y - r), Math.min(w, x + r + 1), Math.min(h, y + r + 1)];
      const box = (s) => s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0];
      const n = box(b);
      out[y * w + x] = n > 0 ? box(a) / n : src[y * w + x];
    }
  return out;
}

const rgb = async (file) => {
  const { data, info } = await sharp(file).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const lumaOf = (data, n) => Float32Array.from({ length: n }, (_, i) => (0.299 * data[i * 3] + 0.587 * data[i * 3 + 1] + 0.114 * data[i * 3 + 2]) / 255);
const inArea = (w, h, [x0, y0, x1, y1]) =>
  Uint8Array.from({ length: w * h }, (_, i) => {
    const x = ((i % w) + 0.5) / w;
    const y = (Math.floor(i / w) + 0.5) / h;
    return +(x >= x0 && x <= x1 && y >= y0 && y <= y1);
  });

async function fixDepth(dir, area) {
  const image = await rgb(path.join(dir, "image.webp"));
  const { w, h } = image;
  const n = w * h;
  const file = path.join(dir, "depth.png");
  const depth = await sharp(file).toColourspace("b-w").extractChannel(0).raw().toBuffer();
  if (depth.length !== n) throw new Error(`${file}: not the size of image.webp`);
  const inside = inArea(w, h, area);
  const luma = lumaOf(image.data, n);

  // The sky without the hair: averaged from pixels well away from it and from other near things.
  const near = Uint8Array.from(depth, (d) => +(d / 255 > NEAR));
  const nearby = dilate(near, w, h, 6);
  let sky = fillFrom(luma, nearby.map((v) => 1 - v), w, h, 40);
  // Again without the strands the first round found.
  const dark = (v, i) => +(inside[i] && luma[i] < v - DARKER);
  const first = dilate(Uint8Array.from(sky, dark), w, h, 2);
  sky = fillFrom(luma, nearby.map((v, i) => +(!v && !first[i])), w, h, 40);
  const strands = Uint8Array.from(sky, dark);

  // Only what hangs on to the hair: grow from the near part through the strands.
  const reach = dilate(strands, w, h, JOIN >> 1);
  const joined = new Uint8Array(n);
  const queue = [];
  const visit = (i) => {
    if (reach[i] && !joined[i]) {
      joined[i] = 1;
      queue.push(i);
    }
  };
  for (let i = 0; i < n; i++) if (inside[i] && near[i] && strands[i] && depth[i] > BODY) visit(i);
  while (queue.length) {
    const i = queue.pop();
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < n - w) visit(i + w);
  }
  const hair = strands.map((v, i) => v & joined[i]);
  const loose = strands.reduce((s, v, i) => s + (v && !near[i] && joined[i] ? 1 : 0), 0);

  if (loose < DONE) return 0;

  // The hair's depth, carried outwards; closed over narrow gaps, soft at the edge.
  const solid = Uint8Array.from(hair, (v, i) => +(v || (inside[i] && depth[i] > BODY)));
  const closed = invert(dilate(invert(dilate(solid, w, h, CLOSE)), w, h, CLOSE));
  const grown = dilate(closed.map((v, i) => +(v || solid[i])), w, h, GROW).map((v, i) => v & inside[i]);
  const body = Uint8Array.from(depth, (d, i) => +(inside[i] && d > BODY));
  const wide = fillFrom(Float32Array.from(depth), body, w, h, 200);
  const level = fillFrom(wide.map((v, i) => (body[i] ? depth[i] : v)), dilate(body, w, h, 12), w, h, 24);
  const target = Float32Array.from(depth, (d, i) => (grown[i] && !body[i] ? Math.max(d, level[i]) : d));
  const soft = fillFrom(target, new Uint8Array(n).fill(1), w, h, 1);
  const changed = dilate(grown, w, h, 2);
  const out = Buffer.from(depth.map((d, i) => (changed[i] ? Math.round(Math.max(d, soft[i])) : d)));
  await save(sharp(out, { raw: { width: w, height: h, channels: 1 } }).toColourspace("srgb").png({ compressionLevel: 9 }), file);
  return loose;
}

/** Dark strokes left in the painted sky: filled from the sky around them. */
async function fixBackground(dir, area) {
  const file = path.join(dir, "bg.webp");
  const { data, w, h } = await rgb(file);
  const n = w * h;
  const inside = inArea(w, h, [area[0] - 0.04, area[1], area[2] + 0.04, area[3] - 0.005]);
  const luma = lumaOf(data, n);
  const all = new Uint8Array(n).fill(1);
  const around = fillFrom(luma, all, w, h, 14);
  const strokes = Uint8Array.from(luma, (v, i) => +(inside[i] && v < around[i] - 0.035));
  const mask = dilate(strokes, w, h, 4).map((v, i) => v & inside[i]);
  const count = mask.reduce((s, v) => s + v, 0);
  if (!count) return 0;
  const edge = fillFrom(Float32Array.from(mask), all, w, h, 2);
  const out = Buffer.from(data);
  for (let c = 0; c < 3; c++) {
    const channel = Float32Array.from({ length: n }, (_, i) => data[i * 3 + c]);
    const fill = fillFrom(fillFrom(channel, mask.map((v) => 1 - v), w, h, 9), all, w, h, 3);
    for (let i = 0; i < n; i++) if (edge[i] > 0) out[i * 3 + c] = Math.round(channel[i] + (fill[i] - channel[i]) * Math.min(1, edge[i] * 1.5));
  }
  await save(sharp(out, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 90 }), file);
  return count;
}

/** Through a second file, so a stopped run never leaves half of one. */
async function save(image, file) {
  await image.toFile(`${file}.tmp`);
  await rename(`${file}.tmp`, file);
}

const only = process.argv[2] ?? "";
for (const [id, area] of Object.entries(PACKS)) {
  if (!id.includes(only)) continue;
  const dir = path.join(PACKS_DIR, id);
  const loose = await fixDepth(dir, area);
  // (bg.webp is always looked at: `npm run bg` remakes it alone, and here a second time is harmless)
  const painted = await fixBackground(dir, area);
  console.log(`${id}: ${loose} px of loose strands joined to the hair, ${painted} px painted out of bg.webp`);
}
