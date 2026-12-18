/**
 * Where does the parallax break? The shader's ray-march (parallax.frag) run on the CPU.
 *
 * When a near object moves, it uncovers background the photo never had. The march then
 * stretches the pixels at the object's edge across that gap: many screen pixels in a row show
 * almost the same image pixel. Those are "stretched" (smears). Their share grows with
 * `movement`, so this finds the largest movement that keeps them rare.
 */

/**
 * Same as the shader. Its uFocusDepth (config focusDepth) only slides the whole picture, which
 * doesn't change which pixels stretch, so the check keeps the default mid-depth.
 */
const FOCUS = 0.5;
const STEPS = 12;
const REFINE = 5;
/**
 * A pixel is stretched when the step to its neighbour on screen moves less than this share of a
 * normal step through the image (about 3× magnified), or goes backwards.
 */
export const STRETCH_RATIO = 0.35;
/**
 * Most of the image that may be stretched at full tilt: the "safe" limit. Set by eye: at 3.9%
 * (cybercity-street at movement 0.07) streaks next to the lantern are already visible.
 * It was 2% before the march's binary search (REFINE): the old march filled part of each gap with
 * copies of the edge, which this check didn't count. 2.5% gives every pack the same safe
 * movement the old 2% did, within 0.005.
 */
export const SAFE_STRETCH_SHARE = 0.025;
/**
 * Highest movement suggested, even for a depth map that never stretches: beyond it the zoom
 * (and so the crop) gets large, and depth-map mistakes start to show.
 */
export const MAX_MOVEMENT = 0.12;
/**
 * With a background layer (bg.webp, `npm run bg`) the gaps show painted background instead of
 * stretched pixels, so only slopes count, and the movement may go up to what the painting
 * covers: BG_MOVEMENT in scripts/depth/background.mjs.
 */
export const BG_MAX_MOVEMENT = 0.16;
/** Same as the shader: the depth ramp at an edge, as UV across the image, and the image's tallness. */
const GAP_RAMP = 0.007;
const TALL = 1.8;
/** Same as the shader: the last share of the ramp below an object's top that bg.webp doesn't cover. */
const BG_TOP = 0.92;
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

/**
 * The image point the march lands on for screen point (bu, bv): marchUv() in the shader; v is
 * top-down. Without the shader's gap fill: that changes what a gap shows, not how big it is.
 */
function march(g: DepthGrid, bu: number, bv: number, kx: number, ty: number) {
  const gapAt = (h: number) => sample(g, bu + kx * (h - FOCUS), bv + ty * (h - FOCUS)) - h;
  let prevH = 1;
  let prevGap = gapAt(1);
  let hit = 0;
  for (let i = 1; i <= STEPS; i++) {
    const layer = 1 - i / STEPS;
    const gap = gapAt(layer);
    if (gap >= 0) {
      // Binary search between prevH (in front of the surface) and layer, as the shader does.
      let front = prevH, frontGap = prevGap, back = layer, backGap = gap;
      for (let j = 0; j < REFINE; j++) {
        const mid = 0.5 * (front + back);
        const midGap = gapAt(mid);
        if (midGap >= 0) {
          back = mid;
          backGap = midGap;
        } else {
          front = mid;
          frontGap = midGap;
        }
      }
      hit = front + (back - front) * (frontGap / Math.min(frontGap - backGap, -0.0001));
      break;
    }
    prevH = layer;
    prevGap = gap;
  }
  return { u: bu + kx * (hit - FOCUS), v: bv + ty * (hit - FOCUS), h: hit };
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The shader's `gap` (parallaxUv): how much the march landed on the wall at an object's edge,
 * where the background layer shows instead. (u, v) and h from march(); v top-down.
 */
function gapAt(g: DepthGrid, u: number, v: number, h: number, kx: number, ty: number) {
  const dx = kx, dy = ty * TALL;
  const len = Math.hypot(dx, dy);
  const rx = (dx / Math.max(len, 1e-6)) * GAP_RAMP;
  const ry = (dy / Math.max(len, 1e-6)) * (GAP_RAMP / TALL);
  const nearSide = sample(g, u - rx, v - ry);
  const farSide = sample(g, u + rx, v + ry);
  const drop = nearSide - farSide;
  const steep = (len * drop) / (2 * GAP_RAMP);
  const t = (h - farSide) / Math.max(drop, 0.001);
  return smoothstep(0.75, 1.5, steep) * (1 - smoothstep(BG_TOP, 1, t));
}

/**
 * Stretched pixels (1) on the grid for one tilt: `kx`, `ky` = offset × movement, in image UV.
 * ky is up-positive like the shader's uOffset.y; the grid runs top-down, so it's flipped here.
 * `bg`: the pack has a background layer, so gaps it covers don't count.
 */
export function stretchMask(g: DepthGrid, kx: number, ky: number, bg = false) {
  const ty = -ky;
  const u = new Float32Array(g.w * g.h);
  const v = new Float32Array(g.w * g.h);
  const covered = new Uint8Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const p = march(g, (x + 0.5) / g.w, (y + 0.5) / g.h, kx, ty);
      const i = y * g.w + x;
      u[i] = p.u;
      v[i] = p.v;
      if (bg && gapAt(g, p.u, p.v, p.h, kx, ty) >= 0.5) covered[i] = 1;
    }
  }
  const mask = new Uint8Array(g.w * g.h);
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const i = y * g.w + x;
      if (covered[i]) continue;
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

/** Share of the image stretched at the worst full-tilt corner. `bg`: the pack has a background layer. */
export function stretchShare(g: DepthGrid, movement: number, vertical: number, bg = false) {
  let worst = 0;
  for (const [ox, oy] of corners(vertical)) {
    const mask = stretchMask(g, ox * movement, oy * movement, bg);
    let n = 0;
    for (let i = 0; i < mask.length; i++) n += mask[i];
    worst = Math.max(worst, n / mask.length);
  }
  return worst;
}

/** The most movement suggested: more with a background layer. */
export const maxMovement = (bg = false) => (bg ? BG_MAX_MOVEMENT : MAX_MOVEMENT);

/** The largest movement (to 0.005) whose worst full-tilt stretch stays within `share`. */
export function safeMovement(g: DepthGrid, vertical: number, share = SAFE_STRETCH_SHARE, bg = false) {
  let lo = 0, hi = maxMovement(bg);
  if (stretchShare(g, hi, vertical, bg) <= share) return hi;
  while (hi - lo > 0.005) {
    const mid = (lo + hi) / 2;
    if (stretchShare(g, mid, vertical, bg) <= share) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo / 0.005) * 0.005;
}
