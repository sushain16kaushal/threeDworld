import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INTERACTIVE, TouchEffects } from "@/lib/interact";
import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";
import { shaderFor } from "@/lib/shaderVariant";

const source = readFileSync("public/shaders/parallax.frag", "utf8");
const packs = readdirSync("public/packs", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const configOf = (id: string): WallpaperConfig => ({ ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(`public/packs/${id}/config.json`, "utf8")) });

describe("shaderFor", () => {
  it.each(packs)("%s: only what's 0 becomes a constant", (id) => {
    const config = configOf(id);
    const out = shaderFor(source, config);
    for (const [key, v] of Object.entries(config)) {
      const name = `u${key[0].toUpperCase()}${key.slice(1)}`;
      if (typeof v !== "number" || !new RegExp(`^uniform float ${name};`, "m").test(source)) continue;
      const off = v === 0 && !(key === "fireworks" && config.midnight > 0);
      expect(out.includes(`const float ${name} = 0.0;`), key).toBe(off);
      expect(out.includes(`uniform float ${name};`), key).toBe(!off);
    }
    // The code itself is untouched.
    const code = (s: string) => s.replace(/^(uniform|const) .*$/gm, "");
    expect(code(out)).toBe(code(source));
  });
  it("keeps the midnight fireworks", () => {
    expect(shaderFor(source, { ...DEFAULT_CONFIG, midnight: 1 })).toContain("uniform float uFireworks;");
  });
  it("keeps what a touch switches on", () => {
    const on = shaderFor(source, { ...DEFAULT_CONFIG, puddles: 1, dayNight: 1, lantern: 1, drone: 1, overcharge: 1 });
    for (const u of ["vec4 uRings[6]", "float uTimeOfDay", "vec2 uLantern", "vec4 uDrone", "vec2 uPower"]) expect(on).toContain(`uniform ${u};`);
  });
});

describe("stopping time", () => {
  const config = { ...DEFAULT_CONFIG, ...configOf("winter-clocktower") };
  const at = () => ({ x: 0.5, y: 0.5 });
  it("uses the live finger and the bursts", () => {
    expect(INTERACTIVE.touchKeys).toContain("timeStop");
    expect(INTERACTIVE.burstKeys).toContain("timeStop");
  });
  // The shader tells a tap from a hold by the burst's size (STOP_HELD), and counts from when the finger came down.
  const held = Number(/STOP_HELD = ([\d.]+)/.exec(source)![1]);
  it.each([[90, true], [600, false]])("%i ms: a tap is %s", (ms, tap) => {
    const t = new TouchEffects();
    t.down({ x: 0.5, y: 1 }, at, config, 0);
    for (let now = 16; now <= ms; now += 16) t.update(0.016, now);
    t.up(ms);
    t.update(0.016, ms + 16);
    expect(t.bursts[0].size < held).toBe(tap);
    expect(t.pointer.age).toBeCloseTo((ms + 16) / 1000, 1);
    for (let i = 0; i < 60; i++) t.update(0.05, 0);
    expect(t.pointer.age).toBeGreaterThan(3); // runs on after the finger has gone
  });
});
