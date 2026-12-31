/**
 * Touch and clock effects: frost that a finger wipes off (`frost`), fireworks that go off where
 * you tap (`fireworks`), and the clock hands and midnight show (`clock`, `midnight`).
 * Three more share one finger, told apart by what it does: a swipe clears the mist (`mist`), a tap
 * calls a drone (`drone`), and holding still overcharges the city until it blacks out (`overcharge`).
 * Two depend on where it lands: a tap on the lantern puts it out or lights it (`lantern`), and a finger
 * on wet ground makes ripples (`puddles`).
 * A hovering car (`hover`) floats by itself and leans with the tilt: a tap on it starts its engine or
 * puts it to sleep (`engine`), a swipe over it changes its paint (`paint`), a hold boosts (`boost`).
 * A swipe can also change the time of day (`dayNight`): it stays where the finger left it.
 *
 * New effects should use the three touch channels instead (INTERACTIVE): a wiped mask, bursts from taps, and
 * the finger itself. The app feeds those for any config key /api/shader lists, so they need no new APK.
 *
 * Like lib/motion.ts, this file has no web or three.js dependencies: the Android app ports it.
 * Points are in image UV with v running up ((0,0) = bottom-left), like the shader's.
 */

import { cropWindow } from "@/lib/crop";
import type { WallpaperConfig } from "@/lib/motion";

/**
 * Which config keys use which touch channel ("interactive" in /api/shader): the channel is on while one of
 * its keys is above 0. An effect that only needs these is a line here, its GLSL and its config key.
 * (Not listed: effects with their own code in the app, like mist, drone or paint.)
 */
export const INTERACTIVE = {
  /** A finger draws on uWipe, on the layer at wipeDepth. */
  wipeKeys: ["frost", "steam", "haze", "trail", "blizzard", "bioTrail", "starRain", "aurora", "meteors"],
  /** A tap sets off one of uBursts, on the layer at burstDepth; holding makes it bigger. */
  burstKeys: ["fireworks", "tapRipple", "petalBurst", "neonPulse", "sparks", "gravity", "timeStop", "sleigh", "smoke", "countdown", "skyLanterns", "starHeart", "villageLights", "moonGlow", "waveSurge", "dolphin", "bloodMoon", "starRain", "infall", "jets", "warp", "cityLights", "planetGlow", "supernova", "crystalPulse", "aurora", "ringPulse", "meteors"],
  /** uTouch and uTouchVel follow the finger, on the layer at touchDepth. */
  touchKeys: ["touchGlow", "wake", "timeStop"],
  /** uClockHands is kept up to date. */
  clockKeys: ["clock"],
} as const satisfies Record<string, readonly (keyof WallpaperConfig)[]>;

type Channel = keyof typeof INTERACTIVE;
/** Whether a pack uses a touch channel. */
export const uses = (c: WallpaperConfig, channel: Channel) => INTERACTIVE[channel].some((k) => c[k] > 0);

/** The live finger (uTouch): eases in and out over these times, its speed over this one. */
export const TOUCH_IN = 0.12;
export const TOUCH_OUT = 0.6;
export const TOUCH_SMOOTH = 0.08;
/** Its speed never gets above this, in UV per second. */
export const TOUCH_MAX_SPEED = 3;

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
/** Effects that tell a tap, a hold and a swipe apart. */
const STILL_KEYS = ["waveSurge", "dolphin", "bloodMoon", "starRain"] as const satisfies readonly (keyof WallpaperConfig)[];
/** The size of the burst a swipe ends in with those: smaller than any tap's, so the shader knows (TAPPED there). */
export const SWIPED = 0.6;
/** With those only a still finger charges: while it moves, the charge drains this many times faster than it fills. */
const DRAG_DRAIN = 5;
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

/** Rings on wet ground that can spread at once (the size of uRings). */
export const MAX_RINGS = 6;
/** Must match the shader: a ring lives this long, and the ground's depth at the bottom of puddleArea. */
export const RING_LIFE = 2.4;
export const PUDDLE_NEAR = 0.86;
/** Ground closer to the horizon than this (share of puddleArea's height) is too far off to touch. */
const PUDDLE_FAR = 0.08;
/** A finger drawn over the water leaves a ring every so often (in screen widths), weaker than a tap's. */
const RING_SPACING = 0.13;
const TRAIL_STRENGTH = 0.6;

/** Depth of a lantern's glass, for finding a tap on it. */
export const LANTERN_DEPTH = 0.82;
/** The flame gutters and dies in this long, and takes this long to catch again. */
export const LANTERN_OUT = 0.9;
export const LANTERN_CATCH = 1.4;

/** Must match the shader: the depth the car's pose turns around, and how many paints it has besides its own. */
export const CAR_DEPTH = 0.85;
export const PAINTS = 4;
/** The new paint takes this long to wash over the car. */
export const PAINT_SECONDS = 0.9;
/** The headlights blink twice while the engine starts, for this long. */
export const ENGINE_START = 0.6;
/** Let go above this charge: the car boosts, for this long. Below, it just settles. */
export const BOOST_FROM = 0.5;
export const BOOST_SECONDS = 2.6;
/** Engine levels: running, and asleep. 0 = as in the picture. */
const ENGINE_ON = 0.6;
const ENGINE_ASLEEP = -1;

/** A swipe this long (in screen widths) takes the picture's sunset all the way to night, or to day. */
export const DAY_SWIPE = 0.7;
/** The light follows the finger over about this long (s). */
const DAY_SMOOTH = 0.15;

type Point = { x: number; y: number };
/** x, y in image UV (v up); age in seconds; strength 0 = unused. */
export type Ring = { x: number; y: number; age: number; strength: number };
/** x, y in image UV (v up); age as uBursts wants it (< 0 = charging); size 0 = unused. */
export type Burst = { x: number; y: number; age: number; size: number };

/** What uDrone wants: x, y in image UV (v up), its searchlight 0..1, how far it banks (radians). */
export type Drone = { x: number; y: number; light: number; bank: number };

/** Whether a touch does anything on this wallpaper. */
export const hasTouch = (c: WallpaperConfig) =>
  uses(c, "wipeKeys") || uses(c, "burstKeys") || uses(c, "touchKeys") ||
  [c.mist, c.drone, c.overcharge, c.lantern, c.puddles, c.dayNight].some((v) => v > 0) ||
  (c.hover > 0 && [c.engine, c.boost, c.paint].some((v) => v > 0));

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

/** The point on the ground of `puddleArea` under a finger, or null when it isn't on it. */
function groundPoint(at: PointAt, config: WallpaperConfig): Point | null {
  const [x0, y0, x1, y1] = config.puddleArea;
  const share = (p: Point) => (1 - p.y - y0) / Math.max(y1 - y0, 0.001); // 0 = horizon, 1 = bottom
  // Where the finger lands depends on the ground's depth, and that on where it lands: settles at once,
  // because the tilt moves points much less than the ground's depth changes.
  let p = at(PUDDLE_NEAR / 2);
  for (let i = 0; i < 4; i++) p = at(PUDDLE_NEAR * clamp(share(p), 0, 1));
  return p.x >= x0 && p.x <= x1 && share(p) >= PUDDLE_FAR && share(p) <= 1 ? p : null;
}

/** Whether a touch is in `area` ([x0, y0, x1, y1], top-left origin), on something at `depth`. */
function touches(at: PointAt, depth: number, [x0, y0, x1, y1]: number[]) {
  const p = at(depth);
  return p.x >= x0 && p.x <= x1 && 1 - p.y >= y0 && 1 - p.y <= y1;
}
const onLantern = (at: PointAt, c: WallpaperConfig) => touches(at, LANTERN_DEPTH, c.lanternArea);
const onCar = (at: PointAt, c: WallpaperConfig) => c.hover > 0 && touches(at, CAR_DEPTH, c.carArea);

export class TouchEffects {
  readonly wipe = new Uint8Array(WIPE_W * WIPE_H);
  readonly bursts: Burst[] = Array.from({ length: MAX_BURSTS }, () => ({ x: 0, y: 0, age: 0, size: 0 }));

  readonly rings: Ring[] = Array.from({ length: MAX_RINGS }, () => ({ x: 0, y: 0, age: 0, strength: 0 }));
  /** For uLantern: 0 = burning, 1 = out, below 0 = flaring up as it catches. */
  lanternOut = 0;

  /** The drone in the air, or null. */
  drone: Drone | null = null;
  /** For uPower: `charge` 0..1 while held, `outage` 1 = just blacked out, falling to 0 = all lights back. */
  readonly power = { charge: 0, outage: 0 };

  /**
   * For uCar (x, y, roll, grow), uDrive (engine, headlights, charge, boost) and uPaint (from, to, spread,
   * direction): see the shader.
   */
  readonly car = {
    x: 0, y: 0, roll: 0, grow: 0,
    engine: 0, headlights: 0, charge: 0, boost: 0,
    paintFrom: 0, paint: 0, spread: 1, direction: 1,
  };
  /** The last tap on the car: running or asleep now, from what level, how long ago. */
  private ignition: { on: boolean; from: number; age: number } | null = null;

  /**
   * For uTouch (x, y, presence, age) and uTouchVel (vx, vy): the finger on the layer at touchDepth. `presence`
   * eases to 1 while it's down and to 0 after; `age` counts from when it came down.
   */
  readonly pointer = { x: 0, y: 0, presence: 0, age: 0, vx: 0, vy: 0 };
  /** Where it is now, while it's down (`pointer` was there at the last frame). */
  private finger: Point | null = null;

  /** For uTimeOfDay: -1 = day, 0 = the picture as it is, 1 = night. */
  timeOfDay = 0;
  /** Where it's heading, and the swipe that sets it: from which time, and along which axis once that's clear. */
  private timeTarget = 0;
  private daySwipe: { from: Point; start: number; axis: "x" | "y" | null } | null = null;

  private gesture: Gesture | null = null;
  private flight: { from: Point; to: Point; exit: Point; age: number } | null = null;
  private level = new Float32Array(WIPE_W * WIPE_H);
  private wiped = false;
  private lastWipe: Point | null = null;
  private charge: { at: Point; since: number; slot: number } | null = null;
  /** With STILL_KEYS: where on the screen the finger last rested, whether it's draining the charge by moving, and whether it ever moved. */
  private rest: { at: Point; moving: boolean; swiped: boolean } | null = null;
  /** The pack's numbers, as of the last touch. */
  private refreeze = REFREEZE_SECONDS;
  private burst = { rise: FW_RISE, life: FW_LIFE, chargeMs: CHARGE_MS };
  private next = 0;
  private nextRing = 0;
  /** Where on the screen the last ring of this touch was made; null = this touch makes none. */
  private lastRing: Point | null = null;
  /** The last tap on the lantern: which way it goes, from what level, how long ago. */
  private flame: { out: boolean; from: number; age: number } | null = null;

  /**
   * Finger down. `s`: where on the screen, both axes in screen widths. `at`: the image point under it
   * at a depth. Then `move` with the same, and `up` or `cancel`.
   */
  down(s: Point, at: PointAt, config: WallpaperConfig, now: number) {
    this.refreeze = config.wipeRefreezeSec;
    this.burst = { rise: config.burstRiseSec, life: config.burstLifeSec, chargeMs: config.burstChargeMs };
    if (uses(config, "wipeKeys")) this.wipeTo(at(config.wipeDepth), config.wipeRadius);
    this.rest = STILL_KEYS.some((k) => config[k] > 0) ? { at: s, moving: false, swiped: false } : null;
    if (config.bloodMoon > 0) this.next = this.weakestSlot();
    if (uses(config, "burstKeys")) this.startCharge(at(config.burstDepth), now);
    if (uses(config, "touchKeys")) {
      this.finger = at(config.touchDepth);
      Object.assign(this.pointer, this.finger, { age: 0, vx: 0, vy: 0 }); // no leap from the last touch
    }
    if (config.dayNight > 0) this.daySwipe = { from: s, start: this.timeTarget, axis: null };
    if (config.puddles > 0) {
      this.lastRing = s;
      this.splash(at, config, 1);
    }
    if (config.mist > 0 || config.drone > 0 || config.overcharge > 0 || config.lantern > 0 || config.hover > 0)
      this.gesture = { kind: "undecided", from: s, at, since: now, config };
  }

  move(s: Point, at: PointAt, config: WallpaperConfig) {
    if (this.rest && Math.hypot(s.x - this.rest.at.x, s.y - this.rest.at.y) > SWIPE_SLOP) this.rest = { at: s, moving: true, swiped: true };
    if (uses(config, "wipeKeys")) this.wipeTo(at(config.wipeDepth), config.wipeRadius);
    if (uses(config, "burstKeys")) this.moveCharge(at(config.burstDepth));
    if (this.finger) this.finger = at(config.touchDepth);
    if (this.daySwipe) this.swipeDay(s);
    const g = this.gesture;
    const last = this.lastRing;
    if (last && g?.kind !== "hold" && Math.hypot(s.x - last.x, s.y - last.y) >= RING_SPACING) {
      this.lastRing = s;
      this.splash(at, config, TRAIL_STRENGTH);
    }
    if (!g) return;
    if (g.kind === "undecided" && Math.hypot(s.x - g.from.x, s.y - g.from.y) > SWIPE_SLOP) {
      const paints = config.paint > 0 && onCar(g.at, config);
      g.kind = config.mist > 0 && !paints ? "swipe" : "none";
      if (paints) this.repaint(s.x < g.from.x ? -1 : 1);
      if (g.kind === "swipe") this.wipeTo(g.at(MIST_DEPTH), config.wipeRadius); // from where the finger came down
    }
    if (g.kind === "swipe") this.wipeTo(at(MIST_DEPTH), config.wipeRadius);
  }

  up(now: number) {
    this.endWipe();
    this.releaseCharge(now);
    this.finger = null;
    this.daySwipe = null;
    const g = this.gesture;
    this.gesture = null;
    this.lastRing = null;
    if (g?.kind === "undecided" && now - g.since < HOLD_MS) {
      if (g.config.lantern > 0 && onLantern(g.at, g.config)) this.toggleLantern();
      else if (g.config.engine > 0 && onCar(g.at, g.config)) this.toggleEngine();
      else if (g.config.drone > 0) this.callDrone(g.at(DRONE_DEPTH));
    }
    if (g?.kind === "hold" && this.car.charge >= BOOST_FROM) {
      this.car.charge = 0;
      this.car.boost = 1;
    }
    if (g?.kind === "hold" && g.config.overcharge > 0 && this.power.charge >= BLACKOUT_FROM * g.config.overcharge) {
      this.power.charge = 0;
      this.power.outage = 1;
    }
  }

  /** Starts the car's engine, or puts it to sleep. */
  toggleEngine() {
    this.ignition = { on: !this.ignition?.on, from: this.car.engine, age: 0 };
  }

  /** The next paint washes over the car, from the left (1) or the right (-1). */
  repaint(direction: 1 | -1) {
    this.car.paintFrom = this.car.paint;
    this.car.paint = (this.car.paint + 1) % (PAINTS + 1);
    this.car.spread = 0;
    this.car.direction = direction;
  }

  /** Puts the lantern out, or lights it again. */
  toggleLantern() {
    this.flame = { out: !this.flame?.out, from: this.lanternOut, age: 0 };
  }

  /** A ring on the wet ground under the finger, if it's on it. */
  private splash(at: PointAt, config: WallpaperConfig, strength: number) {
    const p = groundPoint(at, config);
    if (!p) return;
    this.rings[this.nextRing] = { ...p, age: 0, strength };
    this.nextRing = (this.nextRing + 1) % MAX_RINGS;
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
  wipeTo(p: Point, radius = FINGER) {
    const from = this.lastWipe ?? p;
    // Stamps closer together than the finger's radius join into one stroke.
    const steps = Math.max(1, Math.ceil(Math.hypot(p.x - from.x, (p.y - from.y) * 2) / (radius * 0.4)));
    for (let i = 1; i <= steps; i++) this.stamp(from.x + ((p.x - from.x) * i) / steps, from.y + ((p.y - from.y) * i) / steps, radius);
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

  /** A free slot, else the oldest tap's: taps don't cut off a red moon that's still fading. */
  private weakestSlot() {
    const rank = (b: Burst) => (b.size <= 0 ? 2 : b.size < 1.2 ? 1 : 0) * 1000 + b.age;
    return this.bursts.reduce((best, b, i) => (rank(b) > rank(this.bursts[best]) ? i : best), 0);
  }

  moveCharge(p: Point) {
    if (this.charge) this.charge.at = p;
  }

  /** Finger up: it goes off right there, the bigger the longer it was held. */
  releaseCharge(now: number) {
    if (!this.charge) return;
    const { at, since, slot } = this.charge;
    const held = clamp((now - since) / this.burst.chargeMs, 0, 1);
    // Starts at the end of its rise: no rocket, it bursts under the finger.
    const swipe = this.rest?.swiped && held < 0.25; // (0.25: where a hold starts to count in the shader's surgePower)
    this.bursts[slot] = { x: at.x, y: at.y, age: this.burst.rise, size: swipe ? SWIPED : MIN_SIZE + (MAX_SIZE - MIN_SIZE) * held };
    this.charge = null;
  }

  /** What was being held doesn't go off. */
  private dropCharge() {
    if (this.charge) this.bursts[this.charge.slot].size = 0;
    this.charge = null;
  }

  /** Down (the sun sinks) or left (on to the next) = towards night; up or right = towards day. */
  private swipeDay(s: Point) {
    const d = this.daySwipe!;
    const dx = s.x - d.from.x;
    const dy = s.y - d.from.y;
    if (!d.axis) {
      if (Math.hypot(dx, dy) <= SWIPE_SLOP) return;
      d.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      this.dropCharge(); // a swipe, not a tap
    }
    this.timeTarget = clamp(d.start + (d.axis === "x" ? -dx : dy) / DAY_SWIPE, -1, 1);
  }

  /** The touch was taken away (a scroll, a system gesture): nothing goes off. */
  cancel() {
    this.dropCharge();
    this.daySwipe = null; // the time stays where it got to
    this.lastWipe = null;
    this.lastRing = null;
    this.finger = null;
    this.gesture = null; // an overcharge fades without a blackout
  }

  /** Another wallpaper: nothing carries over to it. */
  reset() {
    this.cancel();
    this.bursts.forEach((b) => (b.size = 0));
    this.rings.forEach((r) => (r.strength = 0));
    this.level.fill(0); // the next update() clears `wipe`
    this.wiped = true;
    this.flight = null;
    this.drone = null;
    this.timeOfDay = this.timeTarget = 0;
    this.flame = null;
    this.lanternOut = 0;
    this.ignition = null;
    Object.assign(this.car, { engine: 0, headlights: 0, charge: 0, boost: 0, paintFrom: 0, paint: 0, spread: 1 });
    this.power.charge = 0;
    this.power.outage = 0;
    Object.assign(this.pointer, { presence: 0, age: 0, vx: 0, vy: 0 });
  }

  /** Once per frame. Returns true when `wipe` changed and has to be uploaded again. */
  update(dt: number, now: number): boolean {
    this.updatePower(dt, now);
    this.updateDrone(dt);
    this.updateLantern(dt);
    this.updatePointer(dt);
    this.timeOfDay += (this.timeTarget - this.timeOfDay) * (1 - Math.exp(-dt / DAY_SMOOTH));
    if (Math.abs(this.timeTarget - this.timeOfDay) < 0.001) this.timeOfDay = this.timeTarget;
    for (const r of this.rings) {
      if (r.strength > 0 && (r.age += dt) >= RING_LIFE) r.strength = 0;
    }
    if (this.charge && this.rest?.moving) {
      this.charge.since = Math.min(now, this.charge.since + dt * 1000 * (1 + DRAG_DRAIN));
      if (this.charge.since >= now) this.rest.moving = false; // empty: it fills again once the finger rests
    }
    this.bursts.forEach((b, i) => {
      if (this.charge?.slot === i) {
        const held = clamp((now - this.charge.since) / this.burst.chargeMs, 0, 1);
        this.bursts[i] = { ...this.charge.at, age: -0.05 - 0.95 * held, size: 1 };
      } else if (b.size > 0) {
        b.age += dt;
        if (b.age > this.burst.rise + this.burst.life) b.size = 0;
      }
    });

    if (!this.wiped) return false;
    let any = false;
    for (let i = 0; i < this.level.length; i++) {
      if (this.level[i] <= 0) {
        this.wipe[i] = 0;
        continue;
      }
      this.level[i] = Math.max(0, this.level[i] - dt / this.refreeze);
      this.wipe[i] = Math.round(this.level[i] * 255);
      any = true;
    }
    this.wiped = any;
    return true;
  }

  /** Once per frame, after `update`, while `hover` is above 0. `offset`: the current uOffset. */
  updateCar(dt: number, now: number, offset: Point, config: WallpaperConfig) {
    const c = this.car;
    const g = this.gesture;
    const t = now / 1000;
    c.boost = Math.max(0, c.boost - dt / BOOST_SECONDS);
    c.charge =
      g?.kind === "hold" && config.boost > 0
        ? clamp((now - g.since - HOLD_MS) / OVERCHARGE_MS, 0, 1)
        : Math.max(0, c.charge - dt / SURGE_FADE_SECONDS);
    c.spread = Math.min(1, c.spread + dt / PAINT_SECONDS);

    // Engine: eases to its new level. Starting, it flares, the car hops and the headlights blink twice.
    let hop = 0;
    let level = 0;
    const i = this.ignition;
    if (i) {
      i.age += dt;
      level = i.from + ((i.on ? ENGINE_ON : ENGINE_ASLEEP) - i.from) * smooth(clamp(i.age / 0.6, 0, 1));
      hop = i.on ? Math.exp(-2.6 * i.age) * Math.sin(i.age * 7) : 0;
      c.engine = Math.min(1, level + (i.on ? 0.9 * Math.exp(-2.6 * i.age) * clamp(i.age * 8, 0, 1) : 0));
      const blinking = i.on && i.age < ENGINE_START;
      c.headlights = blinking ? (Math.floor((i.age / ENGINE_START) * 4) % 2 ? 1 : -1) : c.engine;
    }
    const asleep = clamp(-level, 0, 1);

    // Boost: crouches and trembles while it charges, then leaps at the viewer and settles.
    const u = 1 - c.boost;
    const leap = c.boost > 0 ? config.boost * smooth(clamp(u / 0.08, 0, 1)) * (1 - smooth(clamp((u - 0.25) / 0.75, 0, 1))) : 0;
    const held = c.charge * config.boost;
    const tremble = 0.0022 * held * held;

    // Floating: slow waves that never quite repeat, calmer asleep. It leans into the tilt.
    const float = config.hover * (1 - 0.7 * asleep);
    c.x = float * 0.004 * Math.sin(t * 0.7) + tremble * Math.sin(t * 71) + 0.015 * leap;
    c.y =
      float * (0.0065 * Math.sin(t * 1.15) + 0.0025 * Math.sin(t * 1.9 + 1)) +
      0.016 * hop + 0.007 * Math.max(0, level) - 0.012 * asleep - 0.01 * held - 0.006 * leap + tremble * Math.sin(t * 83);
    c.roll = float * (0.009 * Math.sin(t * 0.83 + 0.5) - 0.04 * offset.x) + 0.03 * leap;
    c.grow = -0.012 * asleep - 0.015 * held + 0.09 * leap;
  }

  private updatePointer(dt: number) {
    const p = this.pointer;
    const f = this.finger;
    p.presence = clamp(p.presence + (f ? dt / TOUCH_IN : -dt / TOUCH_OUT), 0, 1);
    p.age += dt;
    if (dt <= 0) return;
    const ease = 1 - Math.exp(-dt / TOUCH_SMOOTH);
    const speed = (to: number, from: number) => clamp((to - from) / dt, -TOUCH_MAX_SPEED, TOUCH_MAX_SPEED);
    p.vx += ((f ? speed(f.x, p.x) : 0) - p.vx) * ease;
    p.vy += ((f ? speed(f.y, p.y) : 0) - p.vy) * ease;
    if (f) Object.assign(p, f);
  }

  private updatePower(dt: number, now: number) {
    const g = this.gesture;
    const p = this.power;
    if (g?.kind === "undecided" && (g.config.overcharge > 0 || g.config.boost > 0) && now - g.since >= HOLD_MS) g.kind = "hold";
    if (g?.kind === "hold") {
      p.outage = 0; // a new hold brings the power straight back
      p.charge = clamp((now - g.since - HOLD_MS) / OVERCHARGE_MS, 0, 1) * g.config.overcharge;
    } else {
      p.charge = Math.max(0, p.charge - dt / SURGE_FADE_SECONDS);
      p.outage = Math.max(0, p.outage - dt / OUTAGE_SECONDS);
    }
  }

  private updateLantern(dt: number) {
    const f = this.flame;
    if (!f) return;
    f.age += dt;
    const t = clamp(f.age / (f.out ? LANTERN_OUT : LANTERN_CATCH), 0, 1);
    const level = f.from + ((f.out ? 1 : 0) - f.from) * smooth(t);
    // The flame gutters on the way, most in the middle, and flares up a little as it catches.
    const gutter = 0.28 * Math.sin(f.age * 31) * Math.sin(f.age * 13 + 1) * 4 * t * (1 - t);
    const flare = f.out ? 0 : 0.35 * Math.sin(Math.PI * clamp((t - 0.6) / 0.4, 0, 1));
    this.lanternOut = t >= 1 ? (f.out ? 1 : 0) : Math.min(1, level + gutter - flare);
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

  private stamp(x: number, y: number, radius: number) {
    this.wiped = true;
    const x0 = Math.max(0, Math.floor((x - radius) * WIPE_W));
    const x1 = Math.min(WIPE_W - 1, Math.ceil((x + radius) * WIPE_W));
    const y0 = Math.max(0, Math.floor((y - radius / 2) * WIPE_H));
    const y1 = Math.min(WIPE_H - 1, Math.ceil((y + radius / 2) * WIPE_H));
    for (let j = y0; j <= y1; j++)
      for (let i = x0; i <= x1; i++) {
        // The images are about twice as tall as wide, so v counts double.
        const d = Math.hypot((i + 0.5) / WIPE_W - x, ((j + 0.5) / WIPE_H - y) * 2) / radius;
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
