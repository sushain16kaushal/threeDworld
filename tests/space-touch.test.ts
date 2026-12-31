import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TouchEffects, WIPE_H, WIPE_W, type Burst } from "@/lib/interact";
import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";

const configOf = (id: string): WallpaperConfig => ({ ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(`public/packs/${id}/config.json`, "utf8")) });

/** dragged() in parallax.frag, on the mask the app uploads. */
function dragged(t: TouchEffects, b: Burst, c: WallpaperConfig) {
  const texel = (i: number, j: number) => t.wipe[Math.min(WIPE_H - 1, Math.max(0, j)) * WIPE_W + Math.min(WIPE_W - 1, Math.max(0, i))] / 255;
  const read = (u: number, v: number) => {
    const x = u * WIPE_W - 0.5, y = v * WIPE_H - 0.5;
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
    return (texel(i, j) * (1 - f) + texel(i + 1, j) * f) * (1 - g) + (texel(i, j + 1) * (1 - f) + texel(i + 1, j + 1) * f) * g;
  };
  let fresh = 0;
  for (let i = 0; i < 12; i++) fresh = Math.max(fresh, read(b.x + 0.14 * Math.cos(i * 0.5236), b.y + (0.14 * Math.sin(i * 0.5236)) / 1.8));
  if (fresh <= 0) return false;
  const since = Math.max(b.age - c.burstRiseSec, 0);
  const held = 1.5 * Math.min(1, Math.max(0, b.age < 0 ? (-b.age - 0.05) / 0.95 : (b.size - 0.7) / 1.3));
  const age = (1 - fresh) * c.wipeRefreezeSec;
  return age < since + held + 0.12 && age > since - 0.15;
}

const FRAME = 1 / 60;
/** One touch along `path` (0..1 through `ms`), then `after` seconds. Calls `each` every frame once it's let go. */
function touch(c: WallpaperConfig, ms: number, path: (u: number) => { x: number; y: number }, after: number, each: (t: TouchEffects) => void, t = new TouchEffects(), from = 0) {
  const at = (u: number) => () => path(u);
  t.down(path(0), at(0), c, from);
  let now = from;
  for (; now < from + ms; now += FRAME * 1000) {
    t.move(path((now - from) / ms), at((now - from) / ms), c);
    t.update(FRAME, now);
  }
  t.up(now);
  for (let s = 0; s < after; s += FRAME) {
    t.update(FRAME, (now += FRAME * 1000));
    each(t);
  }
  return { t, now };
}

describe.each(["space-blackhole", "space-window", "space-nebula", "space-crystals", "space-astronaut"])("%s: a drag isn't a tap or a hold", (id) => {
  const c = configOf(id);
  const still = () => ({ x: 0.5, y: 0.4 });

  it.each([80, 300, 1500, 2500])("still for %i ms: never a drag", (ms) => {
    touch(c, ms, still, 4.3, (t) => expect(dragged(t, t.bursts[0], c)).toBe(false));
  });

  it.each([0, 0.4, 0.9, 1.3, 2.1])("a swipe at angle %f is a drag for as long as its burst lasts", (angle) => {
    for (const ms of [200, 600, 1200]) {
      touch(c, ms, (u) => ({ x: 0.5 + 0.35 * (u - 0.5) * Math.cos(angle), y: 0.5 + (0.35 * (u - 0.5) * Math.sin(angle)) / 1.8 }), 3,
        (t) => expect(dragged(t, t.bursts[0], c), `${ms} ms, age ${t.bursts[0].age}`).toBe(true));
    }
  });

  it("a hold right after a swipe there still counts", () => {
    const swipe = touch(c, 300, (u) => ({ x: 0.2 + 0.6 * u, y: 0.4 }), 1, () => {});
    touch(c, 700, still, 1, (t) => expect(dragged(t, t.bursts[1], c)).toBe(false), swipe.t, swipe.now);
  });
});
