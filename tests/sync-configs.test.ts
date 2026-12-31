import { jwtVerify } from "jose";
import { describe, expect, it } from "vitest";
import { adminToken, mergeConfig } from "@/scripts/site/sync-configs.mjs";

describe("mergeConfig", () => {
  it("sends only what the repo changed, and keeps the dashboard's tuning", () => {
    const { config, keys, overwritten } = mergeConfig({ glow: 1, fog: 1 }, { glow: 2, fog: 1, jets: 1 }, { glow: 1, fog: 7, jets: 0 });
    expect(config).toEqual({ glow: 2, fog: 7, jets: 1 });
    expect(keys).toEqual(["glow", "jets"]);
    expect(overwritten).toEqual([]);
  });
  it("lets the repo win where both changed a value, and says so", () => {
    const { config, overwritten } = mergeConfig({ glow: 1 }, { glow: 2 }, { glow: 5 });
    expect(config).toEqual({ glow: 2 });
    expect(overwritten).toEqual(["glow"]);
  });
  it("resets a key taken out of the file, but only once", () => {
    expect(mergeConfig({ gravity: 1 }, {}, { gravity: 1 })).toEqual({ config: {}, keys: ["gravity"], overwritten: [] });
    expect(mergeConfig({ gravity: 1 }, {}, { gravity: 0 })).toEqual({ config: { gravity: 0 }, keys: [], overwritten: [] });
  });
  it("compares areas by their numbers", () => {
    expect(mergeConfig({ area: [0, 1] }, { area: [0, 1] }, { area: [0, 0.5] }).keys).toEqual([]);
  });
});

it("signs a short-lived token the site accepts", async () => {
  const secret = "s".repeat(40);
  const { payload } = await jwtVerify(adminToken(secret), new TextEncoder().encode(secret), { algorithms: ["HS256"] });
  expect(payload).toMatchObject({ role: "admin", sub: "config-sync" });
  expect(payload.exp! - payload.iat!).toBe(300);
});
