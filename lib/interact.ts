/**
 * Touch and clock effects: frost that a finger wipes off (`frost`), fireworks that go off where
 * you tap (`fireworks`), and the clock hands and midnight show (`clock`, `midnight`).
 * Three more share one finger, told apart by what it does: a swipe clears the mist (`mist`), a tap
 * calls a drone (`drone`), and holding still overcharges the city until it blacks out (`overcharge`).
 *
 * Like lib/motion.ts, this file has no web or three.js dependencies: the Android app ports it.
 * Points are in image UV with v running up ((0,0) = bottom-left), like the shader's.
 */

import { cropWindow } from "@/lib/crop";
import type { WallpaperConfig } from "@/lib/motion";

/** The wipe mask (uWipe): one byte per texel, 0 = frost, 255 = wiped clear. Row 0 = bottom of the image. */
export const WIPE_W = 64;
export const WIPE_H = 128;
/** Wiped glass freezes over again in this long. */
export const REFREEZE_SECONDS = 9;
/** A finger's radius, in UV across the image. */
const FINGER = 0.075;

/** Bursts from touches that can be in the air at once (the size of uBursts). */
export const MAX_BURSTS = 4;
/** Must match the shader: a burst first rises for FW_RISE seconds, then lives FW_LIFE. */
export const FW_RISE = 0.7;
export const FW_LIFE = 2.4;
/** Holding this long gives the biggest firework. */
export const CHARGE_MS = 1500;
const MIN_SIZE = 0.7;
const MAX_SIZE = 2;

/** Depths the touches land on. Must match the shader. */
export const FROST_DEPTH = 0.65;
export const FIREWORK_DEPTH = 0.02;
export const MIST_DEPTH = 0.12;
export const DRONE_DEPTH = 0.3;

/** A finger that moves further than this (in screen widths) is swiping, not tapping or holding. */
const SWIPE_SLOP = 0.03;
/** Still down after this long: it's a hold, not a tap. */
export const HOLD_MS = 350;
/** From there the overcharge takes this long to fill. */
export const OVERCHARGE_MS = 2000;
/** Let go above this: the lights go out. Below, the surge just fades. */
export const BLACKOUT_FROM = 0.5;
/** From the blackout until the last light is back. */
export const OUTAGE_SECONDS = 4.5;
const SURGE_FADE_SECONDS = 0.6;

/** The drone's visit: flies in, sweeps its light, flies off. */
export const DRONE_IN = 1.5;
export const DRONE_STAY = 4;
export const DRONE_OUT = 1.6;

type Point = { x: number; y: number };
/** x, y in image UV (v up); age as uBursts wants it (< 0 = charging); size 0 = unused. */
export type Burst = { x: number; y: number; age: number; size: number };

/** What uDrone wants: x, y in image UV (v up), its searchlight 0..1, how far it banks (radians). */
export type Drone = { x: number; y: number; light: number; bank: number };

/** Finds the image point at a depth under the finger (touchToImage). */
type PointAt = (depth: number) => Point;
type Gesture = { kind: "undecided" | "swipe" | "hold" | "none"; from: Point; at: PointAt; since: number; config: WallpaperConfig };

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * The image point at `depth` under a touch. `sx`, `sy`: the touch, 0..1 from the screen's
 * top-left. `offset`: the current uOffset. Same framing maths as the shader (cropWindow).
 */
export function touchToImage(
  sx: number,
  sy: number,
  depth: number,
  offset: Point,
  screenAspect: number,
  imageAspect: number,
  config: WallpaperConfig,
): Point {
  const { view } = cropWindow(screenAspect, imageAspect, config);
  const k = config.movement * (depth - config.focusDepth);
  return { x: view.x + sx * view.w + offset.x * k, y: 1 - (view.y + sy * view.h) + offset.y * k };
}

export class TouchEffects {
  readonly wipe = new Uint8Array(WIPE_W * WIPE_H);
  readonly bursts: Burst[] = Array.from({ length: MAX_BURSTS }, () => ({ x: 0, y: 0, age: 0, size: 0 }));

  /** The drone in the air, or null. */
  drone: Drone | null = null;
  /** For uPower: `charge` 0..1 while held, `outage` 1 = just blacked out, falling to 0 = all lights back. */
  readonly power = { charge: 0, outage: 0 };

  private gesture: Gesture | null = null;
  private flight: { from: Point; to: Point; exit: Point; age: number } | null = null;
  private level = new Float32Array(WIPE_W * WIPE_H);
  private wiped = false;
  private lastWipe: Point | null = null;
  private charge: { at: Point; since: number; slot: number } | null = null;
  private next = 0;

  /**
   * Finger down. `s`: where on the screen, both axes in screen widths. `at`: the image point under it
   * at a depth. Then `move` with the same, and `up` or `cancel`.
   */
  down(s: Point, at: PointAt, config: WallpaperConfig, now: number) {
    if (config.frost > 0) this.wipeTo(at(FROST_DEPTH));
    if (config.fireworks > 0) this.startCharge(at(FIREWORK_DEPTH), now);
    if (config.mist > 0 || config.drone > 0 || config.overcharge > 0)
      this.gesture = { kind: "undecided", from: s, at, since: now, config };
  }

  move(s: Point, at: PointAt, config: WallpaperConfig) {
    if (config.frost > 0) this.wipeTo(at(FROST_DEPTH));
    if (config.fireworks > 0) this.moveCharge(at(FIREWORK_DEPTH));
    const g = this.gesture;
    if (!g) return;
    if (g.kind === "undecided" && Math.hypot(s.x - g.from.x, s.y - g.from.y) > SWIPE_SLOP) {
      g.kind = config.mist > 0 ? "swipe" : "none";
      if (g.kind === "swipe") this.wipeTo(g.at(MIST_DEPTH)); // from where the finger came down
    }
    if (g.kind === "swipe") this.wipeTo(at(MIST_DEPTH));
  }

  up(now: number) {
    this.endWipe();
    this.releaseCharge(now);
    const g = this.gesture;
    this.gesture = null;
    if (g?.kind === "undecided" && g.config.drone > 0 && now - g.since < HOLD_MS) this.callDrone(g.at(DRONE_DEPTH));
    if (g?.kind === "hold" && this.power.charge >= BLACKOUT_FROM * g.config.overcharge) {
      this.power.charge = 0;
      this.power.outage = 1;
    }
  }

  /** Sends the drone to `p`; one already in the air turns there. */
  callDrone(p: Point) {
    const side = p.x < 0.5 ? 1 : -1; // comes from the far side and leaves past `p`
    this.flight = {
      from: this.drone ? { x: this.drone.x, y: this.drone.y } : { x: 0.5 + side * 0.7, y: p.y + 0.08 },
      to: p,
      exit: { x: 0.5 - side * 0.7, y: p.y + 0.12 },
      age: 0,
    };
  }

  /** Finger (or mouse button) on the glass at `p`: wipes from the last point to here. */
  wipeTo(p: Point) {
    const from = this.lastWipe ?? p;
    // Stamps closer together than the finger's radius join into one stroke.
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, (p.y - from.y) * 2) / (FINGER * 0.4)));
    for (let i = 1; i <= steps; i++) this.stamp(from.x + ((p.x - from.x) * i) / steps, from.y + ((p.y - from.y) * i) / steps);
    this.lastWipe = p;
  }

  endWipe() {
    this.lastWipe = null;
  }

  /** Finger down on the sky: a spark that grows while it's held. */
  startCharge(p: Point, now: number) {
    this.charge = { at: p, since: now, slot: this.next };
    this.next = (this.next + 1) % MAX_BURSTS;
  }

  moveCharge(p: Point) {
    if (this.charge) this.charge.at = p;
  }

  /** Finger up: it goes off right there, the bigger the longer it was held. */
  releaseCharge(now: number) {
    if (!this.charge) return;
    const { at, since, slot } = this.charge;
    const held = clamp((now - since) / CHARGE_MS, 0, 1);
    // Starts at FW_RISE: no rocket, it bursts under the finger.
    this.bursts[slot] = { x: at.x, y: at.y, age: FW_RISE, size: MIN_SIZE + (MAX_SIZE - MIN_SIZE) * held };
    this.charge = null;
  }

  /** The touch was taken away (a scroll, a system gesture): nothing goes off. */
  cancel() {
    if (this.charge) this.bursts[this.charge.slot].size = 0;
    this.charge = null;
    this.lastWipe = null;
    this.gesture = null; // an overcharge fades without a blackout
  }

  /** Once per frame. Returns true when `wipe` changed and has to be uploaded again. */
  update(dt: number, now: number): boolean {
    this.updatePower(dt, now);
    this.updateDrone(dt);
    this.bursts.forEach((b, i) => {
      if (this.charge?.slot === i) {
        const held = clamp((now - this.charge.since) / CHARGE_MS, 0, 1);
        this.bursts[i] = { ...this.charge.at, age: -0.05 - 0.95 * held, size: 1 };
      } else if (b.size > 0) {
        b.age += dt;
        if (b.age > FW_RISE + FW_LIFE) b.size = 0;
      }
    });

    if (!this.wiped) return false;
    let any = false;
    for (let i = 0; i < this.level.length; i++) {
      if (this.level[i] <= 0) {
        this.wipe[i] = 0;
        continue;
      }
      this.level[i] = Math.max(0, this.level[i] - dt / REFREEZE_SECONDS);
      this.wipe[i] = Math.round(this.level[i] * 255);
      any = true;
    }
    this.wiped = any;
    return true;
  }

  private updatePower(dt: number, now: number) {
    const g = this.gesture;
    const p = this.power;
    if (g?.kind === "undecided" && g.config.overcharge > 0 && now - g.since >= HOLD_MS) g.kind = "hold";
    if (g?.kind === "hold") {
      p.outage = 0; // a new hold brings the power straight back
      p.charge = clamp((now - g.since - HOLD_MS) / OVERCHARGE_MS, 0, 1) * g.config.overcharge;
    } else {
      p.charge = Math.max(0, p.charge - dt / SURGE_FADE_SECONDS);
      p.outage = Math.max(0, p.outage - dt / OUTAGE_SECONDS);
    }
  }

  private updateDrone(dt: number) {
    const f = this.flight;
    if (!f) return;
    f.age += dt;
    const leaving = f.age - DRONE_IN - DRONE_STAY;
    if (leaving >= DRONE_OUT) {
      this.flight = null;
      this.drone = null;
      return;
    }
    // Eases in to the target, hovers with a little bob, then speeds off.
    const tIn = clamp(f.age / DRONE_IN, 0, 1);
    const tOut = clamp(leaving / DRONE_OUT, 0, 1);
    const a = 1 - (1 - tIn) ** 3;
    const b = tOut * tOut;
    const x = f.from.x + (f.to.x - f.from.x) * a + (f.exit.x - f.to.x) * b;
    const y = f.from.y + (f.to.y - f.from.y) * a + (f.exit.y - f.to.y) * b;
    // Leans into its speed (UV/s), so it rights itself as it stops.
    const speed = ((f.to.x - f.from.x) * 3 * (1 - tIn) ** 2) / DRONE_IN + ((f.exit.x - f.to.x) * 2 * tOut) / DRONE_OUT;
    this.drone = {
      x: x + 0.006 * Math.sin(f.age * 1.9) * a,
      y: y + 0.004 * Math.sin(f.age * 2.7) * a,
      light: smooth(clamp((f.age - DRONE_IN * 0.8) / 0.5, 0, 1)) * (1 - smooth(clamp((leaving + 0.4) / 0.4, 0, 1))),
      bank: clamp(-speed * 0.4, -0.45, 0.45),
    };
  }

  private stamp(x: number, y: number) {
    this.wiped = true;
    const x0 = Math.max(0, Math.floor((x - FINGER) * WIPE_W));
    const x1 = Math.min(WIPE_W - 1, Math.ceil((x + FINGER) * WIPE_W));
    const y0 = Math.max(0, Math.floor((y - FINGER / 2) * WIPE_H));
    const y1 = Math.min(WIPE_H - 1, Math.ceil((y + FINGER / 2) * WIPE_H));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        // The images are about twice as tall as wide, so v counts double.
        const d = Math.hypot((i + 0.5) / WIPE_W - x, ((j + 0.5) / WIPE_H - y) * 2) / FINGER;
        const v = clamp((1 - d) * 2.5, 0, 1);
        if (v > this.level[j * WIPE_W + i]) this.level[j * WIPE_W + i] = v;
      }
  }
}

/** Clock hands for uClockHands: hour, minute and second hand in turns (0..1, clockwise from 12), local time. */
export function clockHands(t: Date): [number, number, number] {
  const s = t.getSeconds();
  const m = t.getMinutes() + s / 60;
  const h = (t.getHours() % 12) + m / 60;
  return [h / 12, m / 60, s / 60];
}

/** The midnight fireworks last this long. */
export const MIDNIGHT_MINUTES = 5;

/** Strength of uFireworks now: `fireworks`, or `midnight` during the first minutes of the day. */
export function fireworksNow(config: WallpaperConfig, t: Date) {
  const midnight = t.getHours() === 0 && t.getMinutes() < MIDNIGHT_MINUTES;
  return midnight ? Math.max(config.fireworks, config.midnight) : config.fireworks;
}
