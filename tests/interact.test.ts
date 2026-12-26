import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHARGE_MS, DRONE_DEPTH, DRONE_IN, DRONE_OUT, DRONE_STAY, FIREWORK_DEPTH, FROST_DEPTH, FW_LIFE, FW_RISE, HOLD_MS,
  MIST_DEPTH, OUTAGE_SECONDS, OVERCHARGE_MS, REFREEZE_SECONDS, TouchEffects, WIPE_H, WIPE_W,
  clockHands, fireworksNow, touchToImage,
} from "@/lib/interact";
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
