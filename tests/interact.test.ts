import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CHARGE_MS, FIREWORK_DEPTH, FROST_DEPTH, FW_LIFE, FW_RISE, REFREEZE_SECONDS, TouchEffects, WIPE_H, WIPE_W,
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
  expect(value("FW_RISE")).toBe(FW_RISE);
  expect(value("FW_LIFE")).toBe(FW_LIFE);
});
