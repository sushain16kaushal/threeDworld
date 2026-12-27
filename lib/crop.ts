/**
 * Which part of the image a screen shows: the same maths as the top of parallax.frag,
 * on the CPU, for the preview's crop map. Coordinates are image UV with (0,0) = top-left,
 * so focusX / focusY from config.json go in as-is. (The shader works bottom-up and gets
 * 1 - focusY; the window is symmetric, so the result is the same.)
 */
// Types only: the Node scripts (check:safe, depth) load this file directly, and Node can't
// resolve a value import from "./motion" without its extension.
import type { WallpaperConfig } from "./motion";

export type Rect = { x: number; y: number; w: number; h: number };

/** Screen sizes to preview the framing on. Width × height in pixels, portrait. 20:9 is the most common phone. */
export const DEVICES = [
  { id: "9x16", label: "Phone 16:9", w: 1080, h: 1920, phone: true },
  { id: "9x19.5", label: "Phone 19.5:9", w: 1080, h: 2340, phone: true },
  { id: "9x20", label: "Phone 20:9", w: 1080, h: 2400, phone: true },
  { id: "9x21", label: "Phone 21:9", w: 1080, h: 2520, phone: true },
  { id: "fold", label: "Foldable, inner", w: 1856, h: 2160, phone: false },
  { id: "tablet", label: "Tablet", w: 1600, h: 2560, phone: false },
] as const;

export type DeviceId = (typeof DEVICES)[number]["id"];

/** uCover in the shader: the share of the image's width/height that fills the screen at zoom 1. */
export function cover(screenAspect: number, imageAspect: number) {
  return screenAspect > imageAspect
    ? { x: 1, y: imageAspect / screenAspect }
    : { x: screenAspect / imageAspect, y: 1 };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Largest parallax shift at full tilt, in UV. Same as maxShift() in lib/motion.ts and the shader. */
const parallaxShift = (c: WallpaperConfig) => c.movement * Math.max(clamp(c.focusDepth, 0, 1), 1 - clamp(c.focusDepth, 0, 1));

/**
 * The visible part of the image at rest (`view`), and every part that can come into view at
 * full tilt (`reach`), for a screen and image aspect (width / height). Same maths as the shader.
 * With fit "smart" the view can extend past the image (0..1): that part shows the blurred fill.
 * `unlock` is the unlock-zoom factor (1 = settled).
 */
export function cropWindow(screenAspect: number, imageAspect: number, config: WallpaperConfig, unlock = 1) {
  const c = cover(screenAspect, imageAspect);
  // A hovering car shrinks to fit the screen by itself (carFit in the shader): the picture just covers it.
  const smart = config.fit === "smart" && !(config.hover > 0);
  const [sx0, sy0, sx1, sy1] = config.subject;
  const shift = parallaxShift(config); // largest parallax shift, either direction

  let win = { x: c.x / config.zoom, y: c.y / config.zoom };
  // Smart fit: the subject plus the shift on each side, but no further than the image edges.
  const keepLo = { x: Math.max(sx0 - shift, 0), y: Math.max(sy0 - shift, 0) };
  const keepHi = { x: Math.min(sx1 + shift, 1), y: Math.min(sy1 + shift, 1) };
  // Zoom out until that fits.
  const zoomOut = smart ? Math.max(1, (keepHi.x - keepLo.x) / win.x, (keepHi.y - keepLo.y) / win.y) : 1;
  win = { x: (win.x * zoomOut) / unlock, y: (win.y * zoomOut) / unlock };
  const half = { x: 0.5 * win.x, y: 0.5 * win.y };

  // Same clamp as the shader: keep `shift` of image beyond the window so tilt never runs off the edge.
  const limit = { x: Math.min(half.x + shift, 0.5), y: Math.min(half.y + shift, 0.5) };
  let center = {
    x: clamp(config.focusX, limit.x, 1 - limit.x),
    y: clamp(config.focusY, limit.y, 1 - limit.y),
  };
  if (smart) {
    // Then keep the whole subject on screen (centred on it if it can't fit).
    const keep = (v: number, k0: number, k1: number, h: number) => {
      const lo = k1 - h;
      const hi = k0 + h;
      return lo > hi ? 0.5 * (k0 + k1) : clamp(v, lo, hi);
    };
    center = { x: keep(center.x, keepLo.x, keepHi.x, half.x), y: keep(center.y, keepLo.y, keepHi.y, half.y) };
  }

  const view: Rect = { x: center.x - half.x, y: center.y - half.y, w: win.x, h: win.y };
  // Up/down shift is scaled by `vertical`, like the offset.
  const sy = shift * clamp(config.vertical, 0, 1);
  const reach: Rect = { x: view.x - shift, y: view.y - sy, w: view.w + 2 * shift, h: view.h + 2 * sy };
  return {
    view,
    reach,
    center,
    /** How far smart fit zoomed out (1 = not at all, the screen is filled like cover). */
    zoomOut,
    /** Where the focus point actually lands: differs from focusX/Y when it was clamped. */
    clamped: Math.abs(center.x - config.focusX) > 1e-4 || Math.abs(center.y - config.focusY) > 1e-4,
  };
}

/** The phone shapes the safe zone must hold up on: 16:9 (widest) to 21:9 (tallest). */
export const PHONES = DEVICES.filter((d) => d.phone);

/**
 * The part of the image that is on screen on every phone in PHONES, even at full tilt:
 * the overlap of their visible windows, shrunk by the largest parallax shift (not at an image
 * edge the view reaches: content touching the image edge can slide up to the shift at full tilt).
 * Anything that matters (people, cars, the subject) should be inside it.
 * (The 0.9 s unlock zoom briefly shows a little less; that is not counted.)
 */
export function safeZone(imageAspect: number, config: WallpaperConfig): Rect {
  const sx = parallaxShift(config);
  const sy = sx * clamp(config.vertical, 0, 1);
  let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
  for (const d of PHONES) {
    const { view } = cropWindow(d.w / d.h, imageAspect, config);
    // Shrink each side by the shift, except where the view reaches the image edge: there the
    // edge is on screen at rest (smart fit keeps a subject that touches an edge up to the edge).
    x0 = Math.max(x0, view.x <= 1e-6 ? 0 : view.x + sx);
    y0 = Math.max(y0, view.y <= 1e-6 ? 0 : view.y + sy);
    x1 = Math.min(x1, view.x + view.w >= 1 - 1e-6 ? 1 : view.x + view.w - sx);
    y1 = Math.min(y1, view.y + view.h >= 1 - 1e-6 ? 1 : view.y + view.h - sy);
  }
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** Depth (0..1) from which a pixel counts as a near object: the subject, not the background. */
export const NEAR_DEPTH = 0.6;

/** A row counts as ground when at least this share of it is near. */
const GROUND_ROW_SHARE = 0.4;

/**
 * First row of the ground band: near rows (a street, a rock, the sea) that run from the bottom
 * edge up. Losing a strip of ground is fine, so it isn't part of the subject. `h` = no ground.
 */
export function groundTop(depth: ArrayLike<number>, w: number, h: number, nearDepth = NEAR_DEPTH) {
  const cut = nearDepth * 255;
  let y = h;
  while (y > 0) {
    let near = 0;
    for (let x = 0; x < w; x++) if (depth[(y - 1) * w + x] >= cut) near++;
    if (near < w * GROUND_ROW_SHARE) break;
    y--;
  }
  return y;
}

/**
 * A detected subject covering at least this share of the image isn't one thing to keep on
 * screen (rain on glass, a texture): such packs are better with fit "cover".
 */
export const NO_SUBJECT_AREA = 0.8;

/** Subject detection works on the depth map scaled down to about this width. */
const DETECT_WIDTH = 160;
/** A pixel stands out when it's this much nearer (0..1) than the average around it. */
const POP_DEPTH = 0.12;

/**
 * The subject: a box around what stands out in the depth map (people, cars, drops, a wave
 * against the sky) or is near, as 0..1 coordinates with (0,0) = top-left, like config.json
 * "subject". Left out, because cutting them is fine:
 *  - the ground band along the bottom (groundTop),
 *  - framing: tall, narrow shapes touching the left or right edge (walls, buildings), and
 *    low, wide shapes hanging from the top edge (a ceiling, an awning, a window frame),
 *  - thin wide strips (a horizon line) and specks.
 * It's a first guess: depth can't tell a splash from the water it's in. Check it in the
 * preview (violet box) and draw your own where it's wrong. The whole image when nothing is found.
 */
export function detectSubject(depth: ArrayLike<number>, w: number, h: number, nearDepth = NEAR_DEPTH) {
  return findSubject(depth, w, h, nearDepth).box;
}

/** The subject's pixels on a scaled-down grid (`mask`, sw × sh, 1 = subject) and its box. See detectSubject. */
export function findSubject(depth: ArrayLike<number>, w: number, h: number, nearDepth = NEAR_DEPTH) {
  // Scale down (nearest pixel) so this is quick everywhere.
  const step = Math.max(1, Math.floor(w / DETECT_WIDTH));
  const sw = Math.floor(w / step), sh = Math.floor(h / step);
  const d = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) d[y * sw + x] = depth[y * step * w + x * step] / 255;

  // Average depth around each pixel (box of ~16% of the width), from a summed-area table.
  const sat = new Float64Array((sw + 1) * (sh + 1));
  for (let y = 0; y < sh; y++) {
    let row = 0;
    for (let x = 0; x < sw; x++) {
      row += d[y * sw + x];
      sat[(y + 1) * (sw + 1) + x + 1] = sat[y * (sw + 1) + x + 1] + row;
    }
  }
  const r = Math.max(2, Math.round(sw * 0.08));
  const mean = (x: number, y: number) => {
    const x0 = Math.max(0, x - r), x1 = Math.min(sw, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(sh, y + r + 1);
    const sum = sat[y1 * (sw + 1) + x1] - sat[y0 * (sw + 1) + x1] - sat[y1 * (sw + 1) + x0] + sat[y0 * (sw + 1) + x0];
    return sum / ((x1 - x0) * (y1 - y0));
  };

  const scaled = new Uint8Array(sw * sh);
  for (let i = 0; i < d.length; i++) scaled[i] = d[i] * 255;
  const rows = groundTop(scaled, sw, sh, nearDepth);
  const mask = new Uint8Array(sw * sh);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < sw; x++) {
      const v = d[y * sw + x];
      if (v >= nearDepth || v - mean(x, y) >= POP_DEPTH) mask[y * sw + x] = 1;
    }
  }

  // Connected shapes (4-neighbour flood fill), each judged on its bounding box.
  // Kept shapes stay in `mask` as 1, dropped ones become 2.
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  const seen = new Uint8Array(sw * sh);
  const stack: number[] = [];
  const members: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let bx0 = sw, by0 = sh, bx1 = 0, by1 = 0, count = 0;
    members.length = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      const x = i % sw, y = (i - x) / sw;
      members.push(i);
      count++;
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
      if (y < by0) by0 = y;
      if (y > by1) by1 = y;
      for (const n of [x > 0 ? i - 1 : -1, x < sw - 1 ? i + 1 : -1, y > 0 ? i - sw : -1, y < sh - 1 ? i + sw : -1]) {
        if (n >= 0 && mask[n] && !seen[n]) {
          seen[n] = 1;
          stack.push(n);
        }
      }
    }
    const bw = (bx1 + 1 - bx0) / sw, bh = (by1 + 1 - by0) / sh;
    const speck = count < sw * sh * 0.002;
    const strip = bh < 0.04 && bw > 0.3;
    const framing =
      ((bx0 === 0 || bx1 === sw - 1) && bw < 0.3 && bh > 0.4) || (by0 === 0 && bh < 0.35 && bw > 0.4);
    if (speck || strip || framing) {
      for (const i of members) mask[i] = 2;
      continue;
    }
    x0 = Math.min(x0, bx0 / sw);
    y0 = Math.min(y0, by0 / sh);
    x1 = Math.max(x1, (bx1 + 1) / sw);
    y1 = Math.max(y1, (by1 + 1) / sh);
  }
  for (let i = 0; i < mask.length; i++) if (mask[i] === 2) mask[i] = 0;
  const pad = 0.01;
  const round = (v: number) => Math.round(clamp(v, 0, 1) * 1000) / 1000;
  const box: [number, number, number, number] =
    x1 <= x0 ? [0, 0, 1, 1] : [round(x0 - pad), round(y0 - pad), round(x1 + pad), round(y1 + pad)];
  return { mask, sw, sh, box };
}

export type SafeZoneReport = {
  /** Share of the image that is subject (see findSubject). */
  subject: number;
  /** Share of the subject pixels outside the safe zone, in total and per side (corners count for both sides). */
  outside: number;
  sides: { left: number; right: number; top: number; bottom: number };
};

/**
 * How much of the subject found in a depth map (findSubject: what stands out or is near,
 * without ground and framing) falls outside `zone`.
 * `depth` has one value per pixel, 0..255 (white = near), row by row from the top-left, `w` × `h`.
 */
export function checkSafeZone(depth: ArrayLike<number>, w: number, h: number, zone: Rect, nearDepth = NEAR_DEPTH): SafeZoneReport {
  const { mask, sw, sh } = findSubject(depth, w, h, nearDepth);
  let total = 0, outside = 0, left = 0, right = 0, top = 0, bottom = 0;
  for (let y = 0; y < sh; y++) {
    const fy = (y + 0.5) / sh;
    for (let x = 0; x < sw; x++) {
      if (!mask[y * sw + x]) continue;
      total++;
      const fx = (x + 0.5) / sw;
      const l = fx < zone.x, r = fx > zone.x + zone.w, t = fy < zone.y, b = fy > zone.y + zone.h;
      if (l) left++;
      if (r) right++;
      if (t) top++;
      if (b) bottom++;
      if (l || r || t || b) outside++;
    }
  }
  const share = (n: number) => (total ? n / total : 0);
  return {
    subject: total / (sw * sh),
    outside: share(outside),
    sides: { left: share(left), right: share(right), top: share(top), bottom: share(bottom) },
  };
}
