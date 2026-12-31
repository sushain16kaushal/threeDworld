/**
 * Round planets for a pack: the depth model bulges them (their middle then slides further than their rim when the
 * phone tilts) and joins them to what they touch, and the inpainted bg.webp can keep a ghost of a big one.
 * This gives each planet one clean, almost flat disc in depth.png, and paints sky over it in bg.webp.
 * It also takes the planets' wide glow out of the sky in image.webp (run it once per new image).
 *
 *   node scripts/depth/planets.mjs             every pack in PLANETS
 *
 * Run it after `npm run depth` and `npm run bg` remake a pack in PLANETS: both start over. Safe to run again.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const PACKS = path.resolve(import.meta.dirname, "../../public/packs");
/**
 * Pixels of image.webp. `depth`: the disc's. `halo`: it has a wide glow to take out of the sky. `stars`: a calm piece of sky [x0, y0, x1, y1], for stars behind the planets.
 * `ground`: the planet they stand over, as a circle. Its glow near a planet is taken from further along its edge.
 */
const PLANETS = {
  "space-nebula": {
    planets: [
      { x: 471, y: 527, r: 34, depth: 0.2 },
      { x: 473, y: 681, r: 81, depth: 0.24, halo: true },
      { x: 467, y: 984, r: 216, depth: 0.32, halo: true },
    ],
    stars: [715, 800, 935, 1130],
    ground: { x: 470, y: 2331, r: 1124, glow: 130, turn: 0.27 },
  },
};
/**
 * The disc reaches this far past the rim, so the thin glow round the planet moves with it, and the sky's drift
 * (a few px, uDrift) can't pull the rim into the sky. Both showed as bright arcs behind a planet.
 */
const RIM = 11;
/** The same next to the ground: there the glow is the ground's. */
const RIM_GROUND = 3;
/** How much nearer its middle is than its rim: a hint of roundness. */
const BULGE = 0.02;
/** The painted sky starts this far outside the rim. The glow further out stays: it belongs to the sky. */
const GLOW = 14;
/** The sky a tilt can uncover, px inwards from there: it mirrors the real sky outside, so it's as sharp. */
const SEEN = 45;

/** How far the wide glow round a planet reaches into the sky, px. */
const HALO = 75;

/**
 * Takes the wide glow round the planets out of the sky: it's part of the picture, so it would stay behind as a ring
 * when the planet moves. Glow lifts even the darkest sky, so it's measured on that, by direction and distance;
 * nebula and stars stay. The thin glow at the rim stays too, and moves with the planet.
 */
function removeHalo(image, w, h, planets, above) {
  const out = Float32Array.from(image), TURN = 72;
  for (const p of planets.filter((p) => p.halo)) {
    const usable = (x, y) => x > 0 && y > 0 && x < w && y < h && above(x, y) > 120 && planets.every((o) => o === p || Math.hypot(x - o.x, y - o.y) > o.r + 12);
    const bins = Array.from({ length: TURN * (HALO + 1) }, () => []);
    for (let y = Math.floor(p.y - p.r - HALO - 1); y < p.y + p.r + HALO + 1; y++) for (let x = Math.floor(p.x - p.r - HALO - 1); x < p.x + p.r + HALO + 1; x++) {
      const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y, out = Math.round(Math.hypot(dx, dy) - p.r);
      if (out < 0 || out > HALO || !usable(x + 0.5, y + 0.5)) continue;
      const a = Math.floor(((Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1) * TURN) % TURN;
      bins[a * (HALO + 1) + out].push((y * w + x) * 3);
    }
    // glow[direction][distance][channel]: how much brighter the dark sky is there than at the end of the halo.
    const glow = new Float32Array(TURN * (HALO + 1) * 3);
    for (let a = 0; a < TURN; a++) for (let k = 0; k < 3; k++) {
      const floor = [];
      for (let o = 0; o <= HALO; o++) {
        const v = [];
        for (let j = -3; j <= 3; j++) for (let i = -1; i <= 1; i++) if (o + i >= 0 && o + i <= HALO) for (const q of bins[((a + j + TURN) % TURN) * (HALO + 1) + o + i]) v.push(image[q + k]);
        v.sort((m, n) => m - n);
        floor.push(v.length > 8 ? v[Math.floor(v.length * 0.3)] : NaN);
      }
      // From the outside in, it only ever gets brighter.
      let least = NaN, end = NaN;
      for (let o = HALO; o >= 0; o--) {
        if (!Number.isNaN(floor[o])) { if (Number.isNaN(end)) end = floor[o]; least = Number.isNaN(least) ? floor[o] : Math.max(least, floor[o]); }
        glow[(a * (HALO + 1) + o) * 3 + k] = Number.isNaN(least) ? 0 : least - end;
      }
    }
    for (let y = Math.max(0, Math.floor(p.y - p.r - HALO)); y < Math.min(h, p.y + p.r + HALO); y++) for (let x = Math.max(0, Math.floor(p.x - p.r - HALO)); x < Math.min(w, p.x + p.r + HALO); x++) {
      const X = x + 0.5, Y = y + 0.5, o = Math.hypot(X - p.x, Y - p.y) - p.r;
      if (o < 1 || o >= HALO) continue;
      const inPlanet = Math.min(...planets.map((q) => (q === p ? 99 : Math.hypot(X - q.x, Y - q.y) - q.r)));
      const much = smooth(1, 9, o) * smooth(1, 9, inPlanet) * smooth(130, 260, above(X, Y));
      if (much <= 0) continue;
      const t = ((Math.atan2(Y - p.y, X - p.x) / (2 * Math.PI) + 1) % 1) * TURN - 0.5, a = Math.floor(t), f = t - a, b = Math.floor(o), g = o - b;
      const at = (i, j, k) => glow[(((i + TURN) % TURN) * (HALO + 1) + Math.min(HALO, j)) * 3 + k];
      for (let k = 0; k < 3; k++) out[(y * w + x) * 3 + k] -= much * ((at(a, b, k) * (1 - f) + at(a + 1, b, k) * f) * (1 - g) + (at(a, b + 1, k) * (1 - f) + at(a + 1, b + 1, k) * f) * g);
    }
  }
  return Buffer.from(Uint8ClampedArray.from(out));
}

/** Fills the pixels where hole is 1 with a smooth blend of what's around them (pull-push over a pyramid). */
function fillSmooth(data, hole, w, h, c) {
  if (!hole.some((v) => v)) return;
  if (w < 2 || h < 2) return;
  const W = Math.ceil(w / 2), H = Math.ceil(h / 2);
  const small = new Float32Array(W * H * c), smallHole = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let n = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const X = 2 * x + i, Y = 2 * y + j;
      if (X >= w || Y >= h || hole[Y * w + X]) continue;
      n++;
      for (let k = 0; k < c; k++) small[(y * W + x) * c + k] += data[(Y * w + X) * c + k];
    }
    if (n) for (let k = 0; k < c; k++) small[(y * W + x) * c + k] /= n;
    else smallHole[y * W + x] = 1;
  }
  fillSmooth(small, smallHole, W, H, c);
  const at = (x, y, k) => small[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * c + k];
  const inside = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!hole[y * w + x]) continue;
    inside.push(y * w + x);
    const sx = (x + 0.5) / 2 - 0.5, sy = (y + 0.5) / 2 - 0.5, X = Math.floor(sx), Y = Math.floor(sy), f = sx - X, g = sy - Y;
    for (let k = 0; k < c; k++) data[(y * w + x) * c + k] = (at(X, Y, k) * (1 - f) + at(X + 1, Y, k) * f) * (1 - g) + (at(X, Y + 1, k) * (1 - f) + at(X + 1, Y + 1, k) * f) * g;
  }
  // Smooth out the pyramid's blocks.
  for (let pass = 0; pass < 60; pass++) for (const i of inside) {
    const x = i % w, y = (i - x) / w;
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
    for (let k = 0; k < c; k++) data[i * c + k] = 0.25 * (data[(i - 1) * c + k] + data[(i + 1) * c + k] + data[(i - w) * c + k] + data[(i + w) * c + k]);
  }
}
const holeFor = (planets, w, h, scale, grow) => {
  const hole = new Uint8Array(w * h);
  for (const p of planets) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (Math.hypot((x + 0.5) / scale - p.x, (y + 0.5) / scale - p.y) < p.r + grow) hole[y * w + x] = 1;
  return hole;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

for (const [id, { planets, stars, ground }] of Object.entries(PLANETS)) {
  const file = (name) => path.join(PACKS, id, name);

  // depth.png: the sky's depth behind the planets, then a disc for each.
  const depth = await sharp(await readFile(file("depth.png"))).greyscale().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = depth.info;
  const d = Float32Array.from({ length: w * h }, (_, i) => depth.data[i * channels]);
  fillSmooth(d, holeFor(planets, w, h, 1, RIM + 6), w, h, 1);
  const skyDepth = Buffer.from(d.map((v) => Math.round(v)));
  /** How far above the ground's edge. */
  const above = (x, y) => Math.hypot(x - ground.x, y - ground.y) - ground.r;
  for (const p of planets) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const rim = RIM_GROUND + (RIM - RIM_GROUND) * smooth(10, 40, above(x + 0.5, y + 0.5));
    const r = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    const cover = 1 - smooth(p.r + rim - 1.5, p.r + rim + 1.5, r);
    if (cover <= 0) continue;
    const disc = 255 * (p.depth + BULGE * Math.sqrt(Math.max(0, 1 - (r / p.r) ** 2)));
    const i = y * w + x;
    d[i] = Math.max(d[i], d[i] + (disc - d[i]) * cover); // (what's nearer stays in front)
  }
  await writeFile(file("depth.png"), await sharp(Buffer.from(d.map((v) => Math.round(v))), { raw: { width: w, height: h, channels: 1 } }).png({ compressionLevel: 9 }).toBuffer());

  // bg.webp: sky where the planets are. As big as the image, and the image itself where that's open sky.
  const bw = w, bh = h;
  const old = await sharp(await readFile(file("bg.webp"))).resize(bw, bh, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const original = await sharp(await readFile(file("image.webp"))).resize(bw, bh, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const image = removeHalo(original, bw, bh, planets, above);
  await writeFile(file("image.webp"), await sharp(image, { raw: { width: bw, height: bh, channels: 3 } }).webp({ quality: 95, smartSubsample: true }).toBuffer());
  const soft = await sharp(image, { raw: { width: bw, height: bh, channels: 3 } }).blur(10).raw().toBuffer();
  const scale = 1;
  const nearby = await sharp(skyDepth, { raw: { width: w, height: h, channels: 1 } }).blur(6).extractChannel(0).raw().toBuffer();
  const bg = Float32Array.from(old.data, (v, i) => {
    const n = smooth(4, 10, nearby[(i - (i % 3)) / 3]);
    return image[i] + (v - image[i]) * n;
  });
  const hole = holeFor(planets, bw, bh, scale, GLOW);
  // The smooth part of the sky, without what the ground's glow would spread into it.
  const sky = Float32Array.from(bg);
  const unknown = Uint8Array.from(hole);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (above((x + 0.5) / scale, (y + 0.5) / scale) < ground.glow) unknown[y * bw + x] = 1;
  fillSmooth(sky, unknown, bw, bh, 3);
  const mirror = (v, lo, hi) => { const n = hi - lo, m = (((v - lo) % (2 * n)) + 2 * n) % (2 * n); return lo + (m < n ? m : 2 * n - 1 - m); };
  const read = (data, x, y, k) => data[(Math.min(bh - 1, Math.max(0, Math.round(y * scale - 0.5))) * bw + Math.min(bw - 1, Math.max(0, Math.round(x * scale - 0.5)))) * 3 + k];
  // `off`: how far the real sky around the hole is from what would be painted there. Spread into it, no seam is left.
  const off = new Float32Array(bg.length);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const X = (x + 0.5) / scale, Y = (y + 0.5) / scale;
    const reach = Math.max(...planets.map((p) => p.r + GLOW - Math.hypot(X - p.x, Y - p.y)));
    const sx = mirror(X, stars[0], stars[2]), sy = mirror(Y, stars[1], stars[3]);
    const inHole = hole[y * bw + x];
    if (!inHole && reach < -60) continue;
    const star = !inHole ? 0 : Math.max(0, ...[0, 1, 2].map((k) => read(image, sx, sy, k) - read(soft, sx, sy, k))) > 6 ? 1 : 0.4;
    // The same height over the ground, further along its edge: to the left for the left half, to the right for the right.
    const near = 1 - smooth(0.45 * ground.glow, ground.glow, above(X, Y));
    const right = smooth(-70, 70, X - ground.x);
    const along = (turn, k) => {
      const c = Math.cos(turn), q = Math.sin(turn), dx = X - ground.x, dy = Y - ground.y;
      return read(image, ground.x + c * dx - q * dy, ground.y + q * dx + c * dy, k);
    };
    for (let k = 0; k < 3; k++) {
      const open = sky[(y * bw + x) * 3 + k] + star * smooth(0, 8, reach) * (read(image, sx, sy, k) - read(soft, sx, sy, k));
      const low = near > 0 ? along(-ground.turn, k) * (1 - right) + along(ground.turn, k) * right : 0;
      const painted = open * (1 - near) + low * near;
      if (inHole) bg[(y * bw + x) * 3 + k] = painted;
      else if (near > 0) off[(y * bw + x) * 3 + k] = bg[(y * bw + x) * 3 + k] - painted;
    }
  }
  fillSmooth(off, hole, bw, bh, 3);
  for (let i = 0; i < bg.length; i++) if (hole[(i - (i % 3)) / 3]) bg[i] += off[i];
  // Where a tilt uncovers it, the sky mirrored at the hole's edge.
  const edge = (p, x, y) => Math.hypot(x - p.x, y - p.y) - p.r - GLOW;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    if (!hole[y * bw + x]) continue;
    const X = x + 0.5, Y = y + 0.5;
    let sum = 0;
    const c = [0, 0, 0];
    for (const p of planets) {
      const inwards = -edge(p, X, Y);
      if (inwards <= 0 || inwards >= SEEN + 20) continue;
      const r = Math.max(0.5, p.r + GLOW - inwards), far = (p.r + GLOW + inwards) / r;
      const sx = p.x + (X - p.x) * far, sy = p.y + (Y - p.y) * far;
      const clear = Math.min(...planets.filter((o) => o !== p).map((o) => edge(o, sx, sy)));
      const weight = (1 - smooth(SEEN, SEEN + 20, inwards)) * smooth(0, 12, clear) * smooth(0.45 * ground.glow, ground.glow, above(sx, sy));
      if (weight <= 0) continue;
      sum += weight;
      const fx = sx - 0.5, fy = sy - 0.5, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
      const at = (i, j, k) => image[(Math.min(bh - 1, Math.max(0, j)) * bw + Math.min(bw - 1, Math.max(0, i))) * 3 + k];
      for (let k = 0; k < 3; k++) c[k] += weight * ((at(ix, iy, k) * (1 - u) + at(ix + 1, iy, k) * u) * (1 - v) + (at(ix, iy + 1, k) * (1 - u) + at(ix + 1, iy + 1, k) * u) * v);
    }
    const mix = Math.min(1, sum);
    if (sum > 0) for (let k = 0; k < 3; k++) bg[(y * bw + x) * 3 + k] += (c[k] / sum - bg[(y * bw + x) * 3 + k]) * mix;
  }
  const out = Buffer.from(Uint8ClampedArray.from(bg));
  await writeFile(file("bg.webp"), await sharp(out, { raw: { width: bw, height: bh, channels: 3 } }).webp({ quality: 85 }).toBuffer());
  console.log(`${id}: ${planets.length} planets`);
}
