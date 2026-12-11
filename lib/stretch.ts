/**
 * Where does the parallax break? The shader's ray-march (parallax.frag) run on the CPU.
 *
 * When a near object moves, it uncovers background the photo never had. The march then
 * stretches the pixels at the object's edge across that gap: many screen pixels in a row show
 * almost the same image pixel. Those are "stretched" (smears). Their share grows with
 * `movement`, so this finds the largest movement that keeps them rare.
 */

/** Same as the shader. */
const FOCUS = 0.5;
const STEPS = 12;
/**
 * A pixel is stretched when the step to its neighbour on screen moves less than this share of a
 * normal step through the image (about 3× magnified), or goes backwards.
 */
export const STRETCH_RATIO = 0.35;
/**
 * Most of the image that may be stretched at full tilt: the "safe" limit. Set by eye: at 3%
 * (e.g. cybercity-street at movement 0.07) streaks next to the lantern are already visible.
 */
export const SAFE_STRETCH_SHARE = 0.02;
/**
 * Highest movement suggested, even for a depth map that never stretches: beyond it the zoom
 * (and so the crop) gets large, and depth-map mistakes start to show.
 */
export const MAX_MOVEMENT = 0.12;
/** The check runs on the depth map scaled down to about this width. */
const SAMPLE_WIDTH = 160;

export type DepthGrid = { d: Float32Array; w: number; h: number };

/** depth.png (one byte per pixel, 0..255, top-left first) as 0..1 on a grid about SAMPLE_WIDTH wide. */
export function depthGrid(depth: ArrayLike<number>, w: number, h: number): DepthGrid {
  const step = Math.max(1, Math.floor(w / SAMPLE_WIDTH));
  const gw = Math.floor(w / step), gh = Math.floor(h / step);
  const d = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) d[y * gw + x] = depth[y * step * w + x * step] / 255;
  return { d, w: gw, h: gh };
}

/** Bilinear, clamped to the edges: like GL_LINEAR + GL_CLAMP_TO_EDGE. u, v in 0..1 from the top-left. */
function sample(g: DepthGrid, u: number, v: number) {
  const x = Math.min(g.w - 1, Math.max(0, u * g.w - 0.5));
  const y = Math.min(g.h - 1, Math.max(0, v * g.h - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(g.w - 1, x0 + 1), y1 = Math.min(g.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const a = g.d[y0 * g.w + x0] + (g.d[y0 * g.w + x1] - g.d[y0 * g.w + x0]) * fx;
  const b = g.d[y1 * g.w + x0] + (g.d[y1 * g.w + x1] - g.d[y1 * g.w + x0]) * fx;
  return a + (b - a) * fy;
}

/** The image point the march shows for screen point (bu, bv). Same as the shader; v is top-down. */
function march(g: DepthGrid, bu: number, bv: number, kx: number, ty: number) {
  let prevH = 1;
  let prevGap = sample(g, bu + kx * (1 - FOCUS), bv + ty * (1 - FOCUS)) - 1;
  let hit = 0;
  for (let i = 1; i <= STEPS; i++) {
    const layer = 1 - i / STEPS;
    const gap = sample(g, bu + kx * (layer - FOCUS), bv + ty * (layer - FOCUS)) - layer;
    if (gap >= 0) {
      hit = prevH + (layer - prevH) * (prevGap / Math.min(prevGap - gap, -0.0001));
      break;
    }
    prevH = layer;
    prevGap = gap;
  }
  return { u: bu + kx * (hit - FOCUS), v: bv + ty * (hit - FOCUS) };
}

/**
 * Stretched pixels (1) on the grid for one tilt: `kx`, `ky` = offset × movement, in image UV.
 * ky is up-positive like the shader's uOffset.y; the grid runs top-down, so it's flipped here.
 */
export function stretchMask(g: DepthGrid, kx: number, ky: number) {
  const ty = -ky;
  const u = new Float32Array(g.w * g.h);
  const v = new Float32Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const p = march(g, (x + 0.5) / g.w, (y + 0.5) / g.h, kx, ty);
      u[y * g.w + x] = p.u;
      v[y * g.w + x] = p.v;
    }
  }
  const mask = new Uint8Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const i = y * g.w + x;
      // Step to the right / down neighbour, in units of one grid step.
      const sx = x < g.w - 1 ? (u[i + 1] - u[i]) * g.w : 1;
      const sy = y < g.h - 1 ? (v[i + g.w] - v[i]) * g.h : 1;
      if (sx < STRETCH_RATIO || sy < STRETCH_RATIO) mask[i] = 1;
    }
  }
  return mask;
}

/** The four full-tilt corners the wallpaper can reach (left/right × up/down, up/down scaled by `vertical`). */
const corners = (vertical: number) => [
  [1, vertical],
  [-1, vertical],
  [1, -vertical],
  [-1, -vertical],
];

/** Share of the image stretched at the worst full-tilt corner. */
export function stretchShare(g: DepthGrid, movement: number, vertical: number) {
  let worst = 0;
  for (const [ox, oy] of corners(vertical)) {
    const mask = stretchMask(g, ox * movement, oy * movement);
    let n = 0;
    for (let i = 0; i < mask.length; i++) n += mask[i];
    worst = Math.max(worst, n / mask.length);
  }
  return worst;
}

/** The largest movement (to 0.005) whose worst full-tilt stretch stays within `share`. */
export function safeMovement(g: DepthGrid, vertical: number, share = SAFE_STRETCH_SHARE) {
  let lo = 0, hi = MAX_MOVEMENT;
  if (stretchShare(g, hi, vertical) <= share) return hi;
  while (hi - lo > 0.005) {
    const mid = (lo + hi) / 2;
    if (stretchShare(g, mid, vertical) <= share) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo / 0.005) * 0.005;
}
