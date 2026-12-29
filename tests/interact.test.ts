import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BOOST_SECONDS, CAR_DEPTH, PAINTS, PAINT_SECONDS,
  LANTERN_CATCH, LANTERN_OUT, MAX_RINGS, PUDDLE_NEAR, RING_LIFE,
  CHARGE_MS, DRONE_DEPTH, DRONE_IN, DRONE_OUT, DRONE_STAY, FIREWORK_DEPTH, FROST_DEPTH, FW_LIFE, FW_RISE, HOLD_MS,
  MIST_DEPTH, OUTAGE_SECONDS, OVERCHARGE_MS, REFREEZE_SECONDS, TouchEffects, WIPE_H, WIPE_W,
  DAY_SWIPE, INTERACTIVE, SWIPED, clockHands, fireworksNow, hasTouch, touchToImage, uses,
} from "@/lib/interact";
import { parseConfig } from "@/lib/server/validate";
import { cropWindow } from "@/lib/crop";
import { DEFAULT_CONFIG } from "@/lib/motion";

const at = (t: TouchEffects, x: number, y: number) => t.wipe[Math.floor(y * WIPE_H) * WIPE_W + Math.floor(x * WIPE_W)];

describe("frost", () => {
  it("wipes along the whole stroke, not the rest, and freezes over again", () => {
    const t = new TouchEffects();
    t.wipeTo({ x: 0.2, y: 0.5 });
    t.wipeTo({ x: 0.8, y: 0.5 });
    expect(t.update(0.01, 0)).toBe(true);
    for (const x of [0.2, 0.35, 0.5, 0.65, 0.8]) expect(at(t, x, 0.5)).toBeGreaterThan(240);
    expect(at(t, 0.5, 0.7)).toBe(0);
    for (let s = 0; s < REFREEZE_SECONDS + 1; s += 0.1) t.update(0.1, 0);
    expect(Math.max(...t.wipe)).toBe(0);
    expect(t.update(0.1, 0)).toBe(false); // nothing left to upload
  });
  it("a new stroke doesn't join the last one", () => {
    const t = new TouchEffects();
    t.wipeTo({ x: 0.2, y: 0.5 });
    t.endWipe();
    t.wipeTo({ x: 0.8, y: 0.5 });
    t.update(0.01, 0);
    expect(at(t, 0.5, 0.5)).toBe(0);
  });
});

describe("fireworks", () => {
  const fire = (heldMs: number) => {
    const t = new TouchEffects();
    t.startCharge({ x: 0.5, y: 0.8 }, 0);
    t.update(0.016, heldMs);
    expect(t.bursts[0].age).toBeLessThan(0);
    t.releaseCharge(heldMs);
    return t;
  };
  it("holding longer makes it bigger, up to a limit", () => {
    const [tap, half, full, more] = [0, CHARGE_MS / 2, CHARGE_MS, CHARGE_MS * 5].map((ms) => fire(ms).bursts[0].size);
    expect(tap).toBeLessThan(half);
    expect(half).toBeLessThan(full);
    expect(more).toBe(full);
  });
  it("burns out", () => {
    const t = fire(0);
    t.update(FW_RISE + FW_LIFE, 0);
    expect(t.bursts[0].size).toBe(0);
  });
  it("a cancelled touch sets nothing off", () => {
    const t = new TouchEffects();
    t.startCharge({ x: 0.5, y: 0.8 }, 0);
    t.update(0.016, 100);
    t.cancel();
    t.releaseCharge(200);
    expect(t.bursts.every((b) => b.size === 0)).toBe(true);
  });
  it("the midnight show runs only just after midnight", () => {
    const c = { ...DEFAULT_CONFIG, midnight: 1 };
    expect(fireworksNow(c, new Date(2027, 0, 1, 0, 0, 1))).toBe(1);
    expect(fireworksNow(c, new Date(2027, 0, 1, 0, 5, 0))).toBe(0);
    expect(fireworksNow(c, new Date(2026, 11, 31, 23, 59, 59))).toBe(0);
    expect(fireworksNow(DEFAULT_CONFIG, new Date(2027, 0, 1, 0, 0, 1))).toBe(0);
  });
});

describe("one finger: swipe, tap or hold", () => {
  const c = { ...DEFAULT_CONFIG, mist: 1, drone: 1, overcharge: 1 };
  const p = (x: number, y = 0.5) => [{ x, y }, () => ({ x, y })] as const;
  const wiped = (t: TouchEffects) => t.wipe.some((v) => v > 0);

  it("a tap calls the drone, which arrives, lights up and leaves", () => {
    const t = new TouchEffects();
    t.down(...p(0.3), c, 0);
    t.move(...p(0.31), c); // a finger is never quite still
    t.up(HOLD_MS - 50);
    let now = 300;
    const run = (s: number) => {
      for (let i = 0; i < s * 50; i++) t.update(0.02, (now += 20));
    };
    run(DRONE_IN + 1);
    expect(t.drone!.x).toBeCloseTo(0.3, 1);
    expect(t.drone!.light).toBeCloseTo(1);
    expect(Math.abs(t.drone!.bank)).toBeLessThan(0.01);
    run(DRONE_STAY + DRONE_OUT);
    expect(t.drone).toBeNull();
    expect(wiped(t)).toBe(false);
    expect(t.power).toEqual({ charge: 0, outage: 0 });
  });

  it("a swipe clears the mist from where it began, and does nothing else", () => {
    const t = new TouchEffects();
    t.down(...p(0.2), c, 0);
    t.move(...p(0.8), c);
    t.update(0.01, HOLD_MS * 4);
    t.up(HOLD_MS * 4);
    t.update(0.01, HOLD_MS * 4 + 10);
    for (const x of [0.2, 0.5, 0.8]) expect(at(t, x, 0.5)).toBeGreaterThan(240);
    expect(t.drone).toBeNull();
    expect(t.power).toEqual({ charge: 0, outage: 0 });
  });

  it("a hold overcharges; letting go blacks out, then the power returns", () => {
    const t = new TouchEffects();
    t.down(...p(0.5), c, 0);
    t.update(0.02, HOLD_MS + OVERCHARGE_MS / 2);
    expect(t.power.charge).toBeCloseTo(0.5);
    t.update(0.02, HOLD_MS + OVERCHARGE_MS);
    t.move(...p(0.9), c); // moving now doesn't wipe
    t.up(HOLD_MS + OVERCHARGE_MS);
    expect(t.power).toEqual({ charge: 0, outage: 1 });
    t.update(OUTAGE_SECONDS + 0.1, 9000);
    expect(t.power.outage).toBe(0);
    expect(t.drone).toBeNull();
    expect(wiped(t)).toBe(false);
  });

  it("a short hold or a cancelled one fades without a blackout", () => {
    for (const end of ["up", "cancel"] as const) {
      const t = new TouchEffects();
      const ms = HOLD_MS + OVERCHARGE_MS * (end === "up" ? 0.3 : 1);
      t.down(...p(0.5), c, 0);
      t.update(0.02, ms);
      t[end](ms);
      expect(t.power.outage).toBe(0);
      t.update(1, ms + 1000);
      expect(t.power.charge).toBe(0);
    }
  });

  it("does nothing where they're off", () => {
    const t = new TouchEffects();
    t.down(...p(0.5), DEFAULT_CONFIG, 0);
    t.up(50);
    t.update(0.02, 100);
    expect(t.drone).toBeNull();
  });
});

describe("lantern and puddles", () => {
  const c = {
    ...DEFAULT_CONFIG, overcharge: 1, drone: 1, lantern: 1, puddles: 1,
    lanternArea: [0.2, 0.1, 0.4, 0.4] as [number, number, number, number],
  };
  /** A finger on the image point (x, y from the top), whatever the depth. */
  const p = (x: number, y: number) => [{ x, y: y * 2 }, () => ({ x, y: 1 - y })] as const;
  const live = (t: TouchEffects) => t.rings.filter((r) => r.strength > 0);
  const tap = (t: TouchEffects, x: number, y: number) => {
    t.down(...p(x, y), c, 0);
    t.up(50);
  };

  it("a tap on the lantern puts it out, another lights it, and no drone comes", () => {
    const t = new TouchEffects();
    tap(t, 0.3, 0.25);
    t.update(LANTERN_OUT + 0.1, 100);
    expect(t.lanternOut).toBe(1);
    expect(t.drone).toBeNull();
    tap(t, 0.3, 0.25);
    t.update(LANTERN_CATCH / 2, 200);
    expect(t.lanternOut).toBeLessThan(1);
    t.update(LANTERN_CATCH, 300);
    expect(t.lanternOut).toBe(0);
    expect(live(t)).toHaveLength(0);
  });

  it("a tap elsewhere, a swipe or a hold leaves the lantern alone", () => {
    const t = new TouchEffects();
    tap(t, 0.7, 0.25);
    t.down(...p(0.3, 0.25), c, 0);
    t.move(...p(0.38, 0.25), c);
    t.up(100);
    t.down(...p(0.3, 0.25), c, 0);
    t.update(0.02, HOLD_MS + 100);
    t.up(HOLD_MS + 100);
    t.update(2, 9000);
    expect(t.lanternOut).toBe(0);
  });

  it("a touch on the ground makes a ring there, which fades; a swipe leaves a trail", () => {
    const t = new TouchEffects();
    tap(t, 0.5, 0.8);
    expect(live(t)).toHaveLength(1);
    expect(t.rings[0]).toMatchObject({ x: 0.5, age: 0, strength: 1 });
    expect(t.rings[0].y).toBeCloseTo(0.2);
    t.update(RING_LIFE + 0.1, 100);
    expect(live(t)).toHaveLength(0);
    t.down(...p(0.1, 0.8), c, 0);
    for (let x = 0.12; x < 0.95; x += 0.02) t.move(...p(x, 0.8), c);
    expect(live(t)).toHaveLength(MAX_RINGS);
  });

  it("no rings above the ground, or while holding", () => {
    const t = new TouchEffects();
    tap(t, 0.5, 0.5);
    tap(t, 0.5, 0.61); // on the horizon
    expect(live(t)).toHaveLength(0);
    t.down(...p(0.5, 0.8), c, 0);
    t.update(0.02, HOLD_MS + 100);
    t.move(...p(0.9, 0.8), c);
    expect(live(t)).toHaveLength(1);
  });

  it("another wallpaper starts fresh", () => {
    const t = new TouchEffects();
    tap(t, 0.3, 0.25);
    tap(t, 0.5, 0.8);
    t.wipeTo({ x: 0.5, y: 0.5 });
    t.update(1, 100);
    t.reset();
    expect(t.update(0.02, 200)).toBe(true);
    expect(t.lanternOut).toBe(0);
    expect(live(t)).toHaveLength(0);
    expect(t.wipe.every((v) => v === 0)).toBe(true);
  });

  it("the constants match the shader", () => {
    const shader = readFileSync("public/shaders/parallax.frag", "utf8");
    expect(shader).toContain(`RING_LIFE = ${RING_LIFE.toFixed(1)};`);
    expect(shader).toContain(`PUDDLE_NEAR = ${PUDDLE_NEAR};`);
    expect(shader).toContain(`uniform vec4 uRings[${MAX_RINGS}];`);
  });
});

describe("hovering car", () => {
  const c = { ...DEFAULT_CONFIG, hover: 1, engine: 1, boost: 1, paint: 1, carArea: [0.1, 0.4, 0.9, 0.7] as [number, number, number, number] };
  const p = (x: number, y: number) => [{ x, y: y * 2 }, () => ({ x, y: 1 - y })] as const;
  const still = { x: 0, y: 0 };
  const run = (t: TouchEffects, from: number, seconds: number, config = c) => {
    for (let ms = 0; ms < seconds * 1000; ms += 20) {
      t.update(0.02, from + ms);
      t.updateCar(0.02, from + ms, still, config);
    }
  };
  const tap = (t: TouchEffects, y: number) => {
    t.down(...p(0.5, y), c, 0);
    t.up(50);
  };

  it("a tap starts the engine, another puts it to sleep; a tap beside it does nothing", () => {
    const t = new TouchEffects();
    tap(t, 0.2);
    run(t, 100, 1);
    expect(t.car.engine).toBe(0);
    tap(t, 0.5);
    run(t, 100, 5);
    expect(t.car.engine).toBeCloseTo(0.6, 2);
    expect(t.car.headlights).toBe(t.car.engine);
    tap(t, 0.5);
    run(t, 100, 2);
    expect(t.car.engine).toBe(-1);
  });

  it("a swipe over the car paints it once, in its direction, through all colours and back", () => {
    const t = new TouchEffects();
    for (let n = 1; n <= PAINTS + 1; n++) {
      t.down(...p(0.7, 0.5), c, 0);
      for (const x of [0.6, 0.5, 0.3]) t.move(...p(x, 0.5), c);
      t.up(200);
      expect(t.car.paint).toBe(n % (PAINTS + 1));
      expect(t.car).toMatchObject({ spread: 0, direction: -1, engine: 0 });
    }
    run(t, 0, PAINT_SECONDS + 0.1);
    expect(t.car.spread).toBe(1);
    t.down(...p(0.3, 0.2), c, 0);
    t.move(...p(0.8, 0.2), c);
    expect(t.car.paint).toBe(0);
  });

  it("a hold charges and boosts when let go, without a blackout; cancelled, it settles", () => {
    for (const end of ["up", "cancel"] as const) {
      const t = new TouchEffects();
      t.down(...p(0.5, 0.2), c, 0);
      run(t, 0, (HOLD_MS + OVERCHARGE_MS) / 1000 + 0.1);
      expect(t.car.charge).toBe(1);
      t[end](2500);
      expect(t.car.boost).toBe(end === "up" ? 1 : 0);
      expect(t.power).toEqual({ charge: 0, outage: 0 });
      run(t, 2500, BOOST_SECONDS + 0.1);
      expect(t.car).toMatchObject({ charge: 0, boost: 0 });
      expect(t.car.grow).toBeCloseTo(0);
    }
  });

  it("the picture covers the screen, with no blurred bands, whatever `fit` says", () => {
    const wide = { ...c, fit: "smart" as const, subject: [0, 0.4, 1, 1] as [number, number, number, number] };
    const { view } = cropWindow(9 / 20, 941 / 1672, wide);
    expect(view.y).toBeGreaterThan(0);
    expect(view.y + view.h).toBeLessThan(1);
    expect(cropWindow(9 / 20, 941 / 1672, { ...wide, hover: 0 }).view.h).toBeGreaterThan(1);
  });

  it("does nothing without hover, and its constants match the shader", () => {
    const t = new TouchEffects();
    const off = { ...c, hover: 0 };
    t.down(...p(0.5, 0.5), off, 0);
    t.up(50);
    run(t, 0, 1, off);
    expect(t.car.engine).toBe(0);
    const shader = readFileSync("public/shaders/parallax.frag", "utf8");
    expect(shader).toContain(`CAR_DEPTH = ${CAR_DEPTH};`);
    expect(shader).toContain(`1..${PAINTS} = carTint`);
  });
});

it("clock hands: 3:30 and 15:30 are the same, the hour hand is between hours", () => {
  expect(clockHands(new Date(2026, 0, 1, 15, 30, 15))).toEqual(clockHands(new Date(2026, 0, 1, 3, 30, 15)));
  expect(clockHands(new Date(2026, 0, 1, 3, 30, 0))).toEqual([3.5 / 12, 0.5, 0]);
});

it("a touch lands on the image point under it, with v running up", () => {
  const c = { ...DEFAULT_CONFIG, fit: "cover" as const, zoom: 1.2, movement: 0.1 };
  const mid = touchToImage(0.5, 0.5, 0.5, { x: 0, y: 0 }, 0.5, 0.5, c);
  expect(mid.x).toBeCloseTo(0.5);
  expect(mid.y).toBeCloseTo(0.5);
  expect(touchToImage(0.5, 0, 0.5, { x: 0, y: 0 }, 0.5, 0.5, c).y).toBeGreaterThan(0.5);
  // Full tilt: the far sky (depth 0) moves by half of `movement`.
  expect(touchToImage(0.5, 0.5, 0, { x: 1, y: 0 }, 0.5, 0.5, c).x).toBeCloseTo(0.45);
});

it("shader constants match", () => {
  const frag = readFileSync("public/shaders/parallax.frag", "utf8");
  const value = (name: string) => Number(frag.match(new RegExp(`const float ${name} = ([\\d.]+);`))?.[1]);
  expect(value("FROST_DEPTH")).toBe(FROST_DEPTH);
  expect(value("FW_DEPTH")).toBe(FIREWORK_DEPTH);
  expect(value("MIST_DEPTH")).toBe(MIST_DEPTH);
  expect(value("DRONE_DEPTH")).toBe(DRONE_DEPTH);
  expect(value("FW_RISE")).toBe(FW_RISE);
  expect(value("FW_LIFE")).toBe(FW_LIFE);
});

describe("touch channels", () => {
  const p = (x: number, y: number) => () => ({ x, y });
  const s = { x: 0.5, y: 0.5 };

  it.each(INTERACTIVE.burstKeys)("a tap sets off a burst for %s, and for nothing else", (key) => {
    const c = { ...DEFAULT_CONFIG, [key]: 1 };
    expect(hasTouch(c)).toBe(true);
    const t = new TouchEffects();
    t.down(s, p(0.4, 0.6), c, 0);
    t.up(100);
    expect(t.bursts[0]).toMatchObject({ x: 0.4, y: 0.6, age: FW_RISE });
    expect(t.bursts[0].size).toBeGreaterThan(0);
    t.update(0.1, 200);
    // (starRain is in two lists: it reads the swipe off the mask)
    expect(Math.max(...t.wipe) > 0).toBe(uses(c, "wipeKeys"));
    expect(t.pointer.presence).toBe(0);
  });

  it("a pack's own burst numbers are used", () => {
    const c = { ...DEFAULT_CONFIG, sparks: 1, burstDepth: 0.9, burstRiseSec: 0, burstLifeSec: 1, burstChargeMs: 500 };
    const depths: number[] = [];
    const t = new TouchEffects();
    t.down(s, (d) => (depths.push(d), { x: 0.5, y: 0.5 }), c, 0);
    expect(depths).toEqual([0.9]);
    t.up(500);
    expect(t.bursts[0]).toMatchObject({ age: 0, size: 2 });
    t.update(0.9, 0);
    expect(t.bursts[0].size).toBe(2);
    t.update(0.2, 0);
    expect(t.bursts[0].size).toBe(0);
  });

  it.each(INTERACTIVE.wipeKeys)("a finger draws on the mask for %s, with the pack's width and time", (key) => {
    const c = { ...DEFAULT_CONFIG, [key]: 1, wipeRadius: 0.04, wipeRefreezeSec: 2 };
    expect(hasTouch(c)).toBe(true);
    const t = new TouchEffects();
    t.down(s, p(0.5, 0.5), c, 0);
    t.up(100);
    t.update(0.01, 0);
    expect(at(t, 0.5, 0.5)).toBeGreaterThan(240);
    expect(at(t, 0.57, 0.5)).toBe(0); // inside the default radius, outside this one
    for (let i = 0; i < 21; i++) t.update(0.1, 0);
    expect(Math.max(...t.wipe)).toBe(0);
    expect(t.bursts.some((b) => b.size > 0)).toBe(uses(c, "burstKeys"));
  });

  it.each(INTERACTIVE.touchKeys)("the finger is followed for %s", (key) => {
    const c = { ...DEFAULT_CONFIG, [key]: 1, touchDepth: 0.3 };
    expect(hasTouch(c)).toBe(true);
    const t = new TouchEffects();
    t.down(s, p(0.2, 0.5), c, 0);
    t.update(0.016, 16);
    expect(t.pointer).toMatchObject({ x: 0.2, y: 0.5, vx: 0, vy: 0 }); // no leap from the last touch
    for (let i = 1; i <= 30; i++) {
      t.move(s, p(0.2 + 0.01 * i, 0.5), c);
      t.update(0.02, 0);
    }
    expect(t.pointer.x).toBeCloseTo(0.5);
    expect(t.pointer.vx).toBeCloseTo(0.5, 1); // 0.01 per 0.02 s
    expect(t.pointer.presence).toBe(1);
    t.cancel();
    t.update(0.1, 0);
    expect(t.pointer.presence).toBeGreaterThan(0); // fades, no hard cut
    for (let i = 0; i < 20; i++) t.update(0.1, 0);
    expect(t.pointer.presence).toBe(0);
    expect(t.pointer.vx).toBeCloseTo(0, 3);
  });

  it("a cancelled tap sets nothing off, and a plain pack takes no touches", () => {
    const c = { ...DEFAULT_CONFIG, tapRipple: 1 };
    const t = new TouchEffects();
    t.down(s, p(0.5, 0.5), c, 0);
    t.update(0.016, 16);
    t.cancel();
    expect(t.bursts.every((b) => b.size === 0)).toBe(true);
    expect(hasTouch(DEFAULT_CONFIG)).toBe(false);
  });

  it("every pack's config can be saved, and its tap effects start at once", () => {
    for (const { id } of JSON.parse(readFileSync("public/packs/index.json", "utf8")) as { id: string }[]) {
      const c = { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(`public/packs/${id}/config.json`, "utf8")) };
      expect(parseConfig(c), id).toEqual(c);
      if (c.fireworks > 0 || c.midnight > 0) expect(c.burstDepth, id).toBe(FIREWORK_DEPTH);
      // Where another tap effect has to start at once, a midnight firework climbs first (FW_RISE).
      if (c.timeStop > 0 || c.skyLanterns > 0) expect([c.burstRiseSec, c.burstLifeSec >= FW_RISE + FW_LIFE], id).toEqual([0, true]);
      else if (c.fireworks > 0 || c.midnight > 0) expect([c.burstRiseSec, c.burstLifeSec], id).toEqual([FW_RISE, FW_LIFE]);
      else if (uses(c, "burstKeys")) expect(c.burstRiseSec, id).toBe(0);
      if (c.frost > 0) expect(c.wipeDepth, id).toBe(FROST_DEPTH);
    }
  });
});

describe("time of day", () => {
  const config = { ...DEFAULT_CONFIG, dayNight: 1, petalBurst: 1 };
  const p = () => ({ x: 0.5, y: 0.5 });
  const settle = (t: TouchEffects) => { for (let i = 0; i < 60; i++) t.update(0.05, 1000); };
  const swipe = (t: TouchEffects, dx: number, dy: number) => {
    t.down({ x: 0.5, y: 1 }, p, config, 0);
    t.move({ x: 0.5 + dx, y: 1 + dy }, p, config);
    t.up(200);
    settle(t);
  };

  it("down or left goes to night, up or right to day, and it stays there", () => {
    expect(hasTouch({ ...DEFAULT_CONFIG, dayNight: 1 })).toBe(true);
    for (const [dx, dy, to] of [[0, DAY_SWIPE, 1], [-DAY_SWIPE, 0, 1], [0, -DAY_SWIPE, -1], [DAY_SWIPE, 0, -1]]) {
      const t = new TouchEffects();
      swipe(t, dx, dy);
      expect(t.timeOfDay).toBe(to);
      settle(t);
      expect(t.timeOfDay).toBe(to);
    }
  });
  it("the next swipe goes on from there, no further than night", () => {
    const t = new TouchEffects();
    swipe(t, 0, DAY_SWIPE * 5);
    expect(t.timeOfDay).toBe(1);
    swipe(t, 0, -DAY_SWIPE / 2);
    expect(t.timeOfDay).toBeCloseTo(0.5);
    t.reset();
    expect(t.timeOfDay).toBe(0);
  });
  it("a swipe throws no petals, a tap does and leaves the time alone", () => {
    const t = new TouchEffects();
    t.down({ x: 0.5, y: 1 }, p, config, 0);
    t.update(0.016, 16);
    t.move({ x: 0.5, y: 1.3 }, p, config);
    t.up(200);
    expect(t.bursts.every((b) => b.size === 0)).toBe(true);
    const tap = new TouchEffects();
    tap.down({ x: 0.5, y: 1 }, p, config, 0);
    tap.up(80);
    expect(tap.bursts.some((b) => b.size > 0)).toBe(true);
    expect(tap.timeOfDay).toBe(0);
  });
  it("does nothing on other wallpapers", () => {
    const t = new TouchEffects();
    t.down({ x: 0.5, y: 1 }, p, DEFAULT_CONFIG, 0);
    t.move({ x: 0.5, y: 2 }, p, DEFAULT_CONFIG);
    settle(t);
    expect(t.timeOfDay).toBe(0);
  });
});

describe("waveSurge: only a still finger charges", () => {
  const at = () => ({ x: 0.5, y: 0.5 });
  const run = (config: typeof DEFAULT_CONFIG, x: (ms: number) => number, ms = 1500) => {
    const t = new TouchEffects();
    t.down({ x: x(0), y: 1 }, at, config, 0);
    for (let now = 16; now <= ms; now += 16) {
      t.move({ x: x(now), y: 1 }, at, config);
      t.update(0.016, now);
    }
    t.up(ms);
    return t.bursts[0].size;
  };
  const surge = { ...DEFAULT_CONFIG, waveSurge: 1 };
  const drag = (ms: number) => 0.2 + (0.5 * ms) / 1000;

  it("a hold charges in full, a drag stays a tap", () => {
    expect(run(surge, () => 0.5)).toBeCloseTo(2, 1);
    expect(run(surge, drag)).toBe(SWIPED); // below the shader's TAPPED
  });
  it("a drag that comes to rest charges from there", () => {
    expect(run(surge, (ms) => drag(Math.min(ms, 500)), 2200)).toBeCloseTo(2, 1);
  });
  it("the shader tells a swipe from the quickest tap", () => {
    const tapped = Number(/TAPPED = ([\d.]+)/.exec(readFileSync("public/shaders/parallax.frag", "utf8"))![1]);
    expect(SWIPED).toBeLessThan(tapped);
    expect(run(surge, () => 0.5, 0)).toBeGreaterThan(tapped);
  });
  it("taps don't cut off a red moon that's fading", () => {
    const c = { ...DEFAULT_CONFIG, bloodMoon: 1, dolphin: 1, burstRiseSec: 0, burstLifeSec: 5.5 };
    const t = new TouchEffects();
    t.down({ x: 0.5, y: 1 }, at, c, 0);
    t.up(1600);
    for (let i = 0; i < 8; i++) {
      t.update(0.3, 1700 + i * 300);
      t.down({ x: 0.5, y: 1 }, at, c, 1700 + i * 300);
      t.up(1750 + i * 300);
    }
    expect(t.bursts.some((b) => b.size === 2)).toBe(true);
  });
  it("other packs charge while dragging, as before", () => {
    expect(run({ ...DEFAULT_CONFIG, fireworks: 1 }, drag)).toBeCloseTo(2, 1);
  });
});
