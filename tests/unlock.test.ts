import { beforeEach, describe, expect, it, vi } from "vitest";
import { withDefaults } from "@/lib/site";
import { PRIVATE_ID_RE, newPrivateId, normalizeCode } from "@/lib/unlock";

const s = vi.hoisted(() => ({ result: {} as unknown, blocked: false, failures: 0, redeemed: [] as string[][] }));
vi.mock("@/lib/server/engagement", () => ({ ipHash: () => "ip" }));
vi.mock("@/lib/server/unlock", () => ({
  tooManyFailures: async () => s.blocked,
  recordFailure: async () => void s.failures++,
  redeem: async (...a: string[]) => {
    s.redeemed.push(a);
    if (s.result instanceof Error) throw s.result;
    return s.result;
  },
}));
import { POST } from "@/app/api/unlock/route";

const send = (body: unknown) => POST(new Request("https://auradepth.example/api/unlock", { method: "POST", body: JSON.stringify(body) }));
const good = { code: "aura 7k2p 9xqm", deviceId: "9774d56d682e549c" };
const wallpaper = {
  id: "custom-3f9a1c07be52", title: "Bruno", category: "custom", width: 1024, height: 2048,
  imageUrl: "https://ik.imagekit.io/x/i.webp", depthUrl: "https://ik.imagekit.io/x/d.png", thumbUrl: "https://ik.imagekit.io/x/t.webp",
  bgUrl: null, loopUrl: null, config: withDefaults({}), published: false, featured: false, isPrivate: true, sortOrder: 3,
  updatedAt: "2026-12-25T09:12:44.120Z",
};
beforeEach(() => Object.assign(s, { result: { wallpaper }, blocked: false, failures: 0, redeemed: [] }));

describe("normalizeCode", () => {
  it.each(["AURA-7K2P-9XQM", "aura 7k2p 9xqm", "7k2p9xqm", " Aura-7K2P9XQM "])("%s", (c) => expect(normalizeCode(c)).toBe("AURA-7K2P-9XQM"));
  it("reads look-alikes as digits", () => expect(normalizeCode("AURA-OIL0-0000")).toBe("AURA-0110-0000"));
  it("keeps AURA when it is not the prefix", () => expect(normalizeCode("ARAA1234")).toBe("AURA-ARAA-1234"));
  it.each(["", "AURA", "7K2P-9XQ", "7K2P-9XQMM", "7K2P-9XQU", "7K2P-9XQ!"])("refuses %s", (c) => expect(normalizeCode(c)).toBeNull());
});

it("private ids are valid and random", () => {
  expect(newPrivateId()).toMatch(PRIVATE_ID_RE);
  expect(newPrivateId()).not.toBe(newPrivateId());
});

describe("POST /api/unlock", () => {
  it("returns the pack in the /api/packs shape", async () => {
    const res = await send(good);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({
      code: "AURA-7K2P-9XQM",
      pack: {
        id: wallpaper.id, title: "Bruno", category: "custom", width: 1024, height: 2048, updatedAt: wallpaper.updatedAt,
        files: { image: `${wallpaper.imageUrl}?tr=orig-true`, depth: `${wallpaper.depthUrl}?tr=orig-true`, thumb: `${wallpaper.thumbUrl}?tr=orig-true`, bg: null, loop: null },
        config: wallpaper.config,
      },
    });
    expect(s.redeemed).toEqual([["AURA-7K2P-9XQM", good.deviceId]]);
  });
  it.each([["invalid_code", 404, 1], ["revoked", 410, 0], ["device_limit", 403, 0]])("%s", async (reason, status, failures) => {
    s.result = { reason };
    const res = await send(good);
    expect([res.status, (await res.json()).reason, s.failures]).toEqual([status, reason, failures]);
  });
  it("counts a malformed code as wrong, without a lookup", async () => {
    expect((await send({ ...good, code: "hello" })).status).toBe(404);
    expect([s.failures, s.redeemed.length]).toEqual([1, 0]);
  });
  it("needs a code and a device id", async () => {
    for (const b of [null, {}, { code: good.code }, { ...good, deviceId: "short" }, { ...good, code: 5 }]) expect((await send(b)).status).toBe(400);
  });
  it("blocks guessing, and says so when the database is down", async () => {
    s.blocked = true;
    expect((await send(good)).status).toBe(429);
    expect(s.redeemed).toEqual([]);
    s.blocked = false;
    s.result = new Error("down");
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await (await send(good)).json()).reason).toBe("unavailable");
  });
});
