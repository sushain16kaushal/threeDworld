import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_SETTINGS } from "@/lib/site";
import { INTERACTIVE } from "@/lib/interact";
import { DEFAULT_CONFIG } from "@/lib/motion";

vi.mock("node:fs/promises", async (original) => {
  const real = await original<typeof import("node:fs/promises")>();
  return { ...real, readFile: vi.fn(real.readFile) };
});
vi.mock("@/lib/server/data", () => ({
  getPublicSiteData: async () => ({ wallpapers: [{ imageUrl: "", depthUrl: "", thumbUrl: "" }], settings: EMPTY_SETTINGS }),
}));

import { GET as getShader } from "@/app/api/shader/route";
import { GET as getSyncState } from "@/app/api/sync-state/route";
import { ANIMATED_KEYS, UNIFORMS } from "@/lib/server/shader";

const request = (etag?: string) =>
  new Request("https://auradepth.example/api", { headers: etag ? { "If-None-Match": etag } : {} });
const readFile = vi.mocked(fs.readFile);
const source = await fs.readFile("public/shaders/parallax.frag");

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));

describe("GET /api/shader", () => {
  it("returns the contract for the served file, then 304", async () => {
    const res = await getShader(request());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      version: expect.stringMatching(/^[0-9a-f]{16}$/),
      shaderUrl: "https://auradepth.example/shaders/parallax.frag",
      sha256: createHash("sha256").update(source).digest("hex"),
      minAppVersionCode: 13,
      defaults: {
        movement: 0.07, zoom: 1.09, smoothing: 0.1, vertical: 0.2, sensitivity: 1.5, focusDepth: 0.5,
        sheen: 0.5, glow: 0.4, fog: 0.4, snowFront: 1, unlockZoom: 0.1, focusX: 0.5, focusY: 0.5,
        tapRippleFlat: 0.5, wipeDepth: 0.65, wipeRefreezeSec: 9, wipeRadius: 0.075, burstDepth: 0.02, burstRiseSec: 0.7,
        burstLifeSec: 2.4, burstChargeMs: 1500, touchDepth: 0.5, horizon: 0.5, ringSize: 2,
      },
      animatedKeys: ANIMATED_KEYS,
      uniforms: UNIFORMS,
      interactive: INTERACTIVE,
    });
    expect(res.headers.get("etag")).toBe(`"${body.version}"`);
    expect((await getShader(request(res.headers.get("etag")!))).status).toBe(304);
    expect((await (await getSyncState(request())).json()).shaderVersion).toBe(body.version);
  });

  it("changes the version, and the sync state's ETag, with the file", async () => {
    const before = await (await getShader(request())).json();
    const state = await getSyncState(request());
    readFile.mockResolvedValueOnce(Buffer.from("changed"));
    expect((await (await getShader(request())).json()).version).not.toBe(before.version);
    readFile.mockResolvedValueOnce(Buffer.from("changed"));
    expect((await getSyncState(request(state.headers.get("etag")!))).status).toBe(200);
  });

  it("answers 500 without the file, while packs still sync", async () => {
    readFile.mockRejectedValueOnce(new Error("ENOENT"));
    expect((await getShader(request())).status).toBe(500);
    readFile.mockRejectedValueOnce(new Error("ENOENT"));
    const state = await getSyncState(request());
    expect(state.status).toBe(200);
    expect((await state.json()).shaderVersion).toBeNull();
  });
});

describe("parallax.frag", () => {
  /** Set by the app's own code. A new name here needs a new APK: raise SHADER_MIN_APP_VERSION_CODE. */
  const NATIVE = [
    "uImage", "uDepth", "uBlur", "uBg", "uHasBg", "uWipe", "uBursts", "uDrone", "uPower", "uLantern", "uRings",
    "uCar", "uDrive", "uPaint", "uCarLights", "uTouch", "uTouchVel", "uClockHands", "uOffset", "uCover",
    "uFocus", "uFit", "uSubject", "uUnlock", "uTime", "uStress",
    // An app that doesn't know this one leaves it at 0, which is the picture as it is: no new minimum version.
    "uTimeOfDay",
  ];
  /** Known not to animate by themselves. Any other number must be in ANIMATED_KEYS. */
  const STILL = ["movement", "zoom", "focusDepth", "dof", "sheen", "light", "flare", "snowFront", "frost", "spinAngle",
    // Touch channels: nothing moves until a finger does.
    ...INTERACTIVE.burstKeys, ...INTERACTIVE.wipeKeys, ...INTERACTIVE.touchKeys,
    "tapRippleFlat", "ringSize", "wipeDepth", "wipeRefreezeSec", "burstDepth", "burstRiseSec", "burstLifeSec", "touchDepth",
    "dayNight", "horizon"];
  const declared = [...source.toString("utf8").matchAll(/^uniform (\w+) (\w+)/gm)].map(([, type, name]) => ({ type, name }));

  it("draws every effect the touch channels are for", () => {
    const names = declared.map((u) => u.name);
    for (const key of Object.values(INTERACTIVE).flat()) expect(names).toContain(`u${key[0].toUpperCase()}${key.slice(1)}`);
  });

  it("still has every native uniform", () => {
    expect(declared.map((u) => u.name)).toEqual(expect.arrayContaining(NATIVE));
  });

  it.each(declared.filter((u) => !NATIVE.includes(u.name)))("the app can set $name ($type) from the config", ({ type, name }) => {
    const key = name[1].toLowerCase() + name.slice(2);
    expect(DEFAULT_CONFIG).toHaveProperty(key);
    if (type === "vec4") expect([...UNIFORMS.areaBounds, ...UNIFORMS.areaCenter]).toContain(key);
    else if (type === "vec2") expect(UNIFORMS.points).toContain(key);
    else {
      expect(type).toBe("float");
      expect([...ANIMATED_KEYS, ...STILL]).toContain(key);
    }
  });
});
