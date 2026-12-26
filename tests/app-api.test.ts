import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_SETTINGS, withDefaults, type PublicSiteData, type SiteSettings, type SiteWallpaper } from "@/lib/site";

// The routes run for real; only the database, the login and the network are replaced.
const db = vi.hoisted(() => ({ site: null as unknown, settings: null as unknown }));
const login = vi.hoisted(() => ({ ok: true }));

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/server/data", () => ({
  SITE_TAG: "site",
  getPublicSiteData: async () => db.site,
  getSettings: async () => db.settings,
  updateSettings: async (s: object) => void (db.settings = { ...s, updatedAt: null }),
}));
vi.mock("@/lib/server/auth", () => ({
  requireAdmin: async () =>
    login.ok ? { email: "admin@example.com" } : { response: Response.json({ error: "Not logged in." }, { status: 401 }) },
}));

import { PUT } from "@/app/api/admin/settings/route";
import { GET as getAppUpdate } from "@/app/api/app-update/route";
import { GET as getPacks } from "@/app/api/packs/route";
import { GET as getSyncState } from "@/app/api/sync-state/route";

const RELEASES = "https://github.com/deepika020405/3Ddemoproject/releases/download";
const SHA = "ab".repeat(32);

const release: SiteSettings = {
  ...EMPTY_SETTINGS,
  apkUrl: `${RELEASES}/v1.1.4/Auradepth-v1.1.4.apk`,
  apkVersion: "1.1.4",
  apkSize: "28 MB",
  apkVersionCode: 6,
  apkSha256: SHA,
  apkNotBefore: "2026-12-23T10:35:00.000Z",
  apkReleaseNotes: "Fixes.",
};
const wallpaper = (id: string): SiteWallpaper => ({
  id,
  title: "Cyber Samurai",
  category: "anime",
  width: 1080,
  height: 2400,
  imageUrl: `https://ik.imagekit.io/x/${id}/image.webp`,
  depthUrl: `https://ik.imagekit.io/x/${id}/depth.png`,
  thumbUrl: `https://ik.imagekit.io/x/${id}/thumb.webp`,
  bgUrl: null,
  loopUrl: null,
  config: withDefaults({}),
  published: true,
  featured: false,
  isPrivate: false,
  sortOrder: 0,
  minAppVersionCode: null,
  updatedAt: "2026-12-23T10:30:00.000Z",
});
const setSite = (wallpapers: SiteWallpaper[], settings = release) => {
  db.site = { wallpapers, settings } satisfies PublicSiteData;
};
const request = (etag?: string) =>
  new Request("https://auradepth.example/api", { headers: etag ? { "If-None-Match": etag } : {} });
const syncState = async () => (await getSyncState(request())).json();

const fetchMock = vi.fn<typeof fetch>();
const save = (changes: Record<string, unknown> = {}) =>
  PUT(
    new Request("https://auradepth.example/api/admin/settings", {
      method: "PUT",
      body: JSON.stringify({ ...release, apkVersionCode: 7, ...changes }),
    }),
  );

beforeEach(() => {
  setSite([wallpaper("a"), wallpaper("b")]);
  db.settings = release;
  login.ok = true;
  fetchMock.mockReset().mockImplementation(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

describe("GET /api/sync-state", () => {
  it("returns the state with an ETag, then 304", async () => {
    const res = await getSyncState(request());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-cache");
    const etag = res.headers.get("etag")!;
    const { version } = await (await getPacks(request())).json();
    expect(await res.json()).toEqual({
      packsVersion: version,
      shaderVersion: expect.stringMatching(/^[0-9a-f]{16}$/),
      appVersionCode: 6,
      notBefore: release.apkNotBefore,
    });

    for (const sent of [etag, `W/${etag}`, `"old", ${etag}`]) {
      const again = await getSyncState(request(sent));
      expect(again.status).toBe(304);
      expect(again.headers.get("etag")).toBe(etag);
      expect(await again.text()).toBe("");
    }
    expect((await getSyncState(request('"old"'))).status).toBe(200);
  });

  it("changes packsVersion on an edit, a reorder and a removal", async () => {
    const [a, b] = [wallpaper("a"), wallpaper("b")];
    const versions = new Set([(await syncState()).packsVersion]);
    for (const list of [[{ ...a, updatedAt: "2026-12-23T11:00:00.000Z" }, b], [b, a], [a]]) {
      setSite(list);
      versions.add((await syncState()).packsVersion);
    }
    expect(versions.size).toBe(4);
  });

  it("has no app version until the release is complete", async () => {
    setSite([wallpaper("a")], { ...release, apkSha256: null });
    expect(await syncState()).toMatchObject({ appVersionCode: null, notBefore: null });
  });
});

describe("GET /api/packs", () => {
  it("returns the exact contract, and 304 for a known version", async () => {
    setSite([wallpaper("a")]);
    const res = await getPacks(request());
    expect(await res.json()).toEqual({
      version: expect.any(String),
      packs: [
        {
          id: "a",
          title: "Cyber Samurai",
          category: "anime",
          width: 1080,
          height: 2400,
          updatedAt: "2026-12-23T10:30:00.000Z",
          files: {
            image: "https://ik.imagekit.io/x/a/image.webp?tr=orig-true",
            depth: "https://ik.imagekit.io/x/a/depth.png?tr=orig-true",
            thumb: "https://ik.imagekit.io/x/a/thumb.webp?tr=orig-true",
            bg: null,
            loop: null,
          },
          config: withDefaults({}),
        },
      ],
    });
    expect((await getPacks(request(res.headers.get("etag")!))).status).toBe(304);
  });

  it("has minAppVersionCode only on packs that need it", async () => {
    setSite([wallpaper("a"), { ...wallpaper("b"), minAppVersionCode: 9 }]);
    const { packs } = await (await getPacks(request())).json();
    expect(packs[0]).not.toHaveProperty("minAppVersionCode");
    expect(packs[1].minAppVersionCode).toBe(9);
  });
});

describe("GET /api/app-update", () => {
  it("returns the exact contract", async () => {
    expect(await (await getAppUpdate()).json()).toEqual({
      versionCode: 6,
      versionName: "1.1.4",
      apkUrl: release.apkUrl,
      apkSize: "28 MB",
      apkSha256: SHA,
      notBefore: release.apkNotBefore,
      releaseNotes: "Fixes.",
      forceUpdate: false,
    });
  });
});

it("every endpoint answers 500 when the database was unreachable", async () => {
  setSite([], EMPTY_SETTINGS);
  for (const res of [await getSyncState(request()), await getPacks(request()), await getAppUpdate()]) {
    expect(res.status).toBe(500);
  }
});

describe("PUT /api/admin/settings", () => {
  it("needs a login", async () => {
    login.ok = false;
    expect((await save()).status).toBe(401);
    expect(db.settings).toBe(release);
  });

  it("publishes a new version: lowercase hash, notBefore in 5 minutes", async () => {
    const before = Date.now();
    const res = await save({ apkSha256: SHA.toUpperCase() });
    expect(res.status).toBe(200);
    const saved = await res.json();
    expect(saved).toMatchObject({ apkVersionCode: 7, apkSha256: SHA });
    const delay = Date.parse(saved.apkNotBefore) - before;
    expect(delay).toBeGreaterThanOrEqual(300_000);
    expect(delay).toBeLessThan(310_000);
  });

  it.each([
    ["http", { apkUrl: "http://github.com/deepika020405/3Ddemoproject/releases/download/v1/a.apk" }],
    ["another host", { apkUrl: "https://evil.example/a.apk" }],
    ["a lookalike host", { apkUrl: "https://github.com.evil.example/deepika020405/3Ddemoproject/releases/download/v1/a.apk" }],
    ["another repo", { apkUrl: "https://github.com/someone/else/releases/download/v1/a.apk" }],
    ["a path that climbs out", { apkUrl: `${RELEASES}/../../../../someone/else/a.apk` }],
    ["an encoded path that climbs out", { apkUrl: `${RELEASES}/..%2f..%2fa.apk` }],
    ["login data in the link", { apkUrl: "https://auradepth.example@evil.example/a.apk" }],
    ["the checksum file's link", { apkUrl: `${release.apkUrl}.sha256` }],
    ["a short hash", { apkSha256: "abc" }],
    ["a non-hex hash", { apkSha256: "z".repeat(64) }],
    ["no hash", { apkSha256: null }],
    ["no version name", { apkVersion: "" }],
    ["no version code", { apkVersionCode: null }],
    ["a fractional version code", { apkVersionCode: 7.5 }],
    ["version code 0", { apkVersionCode: 0 }],
    ["a lower version code", { apkVersionCode: 5 }],
  ])("rejects %s without saving or fetching", async (_name, changes) => {
    expect((await save(changes)).status).toBe(400);
    expect(db.settings).toBe(release);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a file on our own domain", async () => {
    expect((await save({ apkUrl: "https://www.auradepth.example/app/a.apk" })).status).toBe(200);
  });

  it("rejects an APK that isn't live", async () => {
    fetchMock.mockImplementation(async () => new Response(null, { status: 404 }));
    expect((await save()).status).toBe(400);
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    expect((await save()).status).toBe(400);
    expect(db.settings).toBe(release);
  });

  it.each([403, 405])("falls back to a one-byte GET when HEAD answers %i", async (status) => {
    fetchMock.mockImplementation(async (_url, init) => new Response(null, { status: init?.method === "HEAD" ? status : 206 }));
    expect((await save()).status).toBe(200);
    expect(fetchMock.mock.lastCall![1]).toMatchObject({ headers: { Range: "bytes=0-0" }, redirect: "follow" });
  });

  it("keeps notBefore when only the notes change, renews it when the file does", async () => {
    const notes = await (await save({ apkVersionCode: 6, apkReleaseNotes: "New notes" })).json();
    expect(notes).toMatchObject({ apkReleaseNotes: "New notes", apkNotBefore: release.apkNotBefore });
    const fixed = await (await save({ apkVersionCode: 6, apkSha256: "cd".repeat(32) })).json();
    expect(fixed.apkNotBefore).not.toBe(release.apkNotBefore);
  });

  it("takes the release down when the link is cleared", async () => {
    expect((await save({ apkUrl: "" })).status).toBe(400);
    const res = await save({ apkUrl: "", apkVersionCode: null, apkSha256: "" });
    expect(await res.json()).toMatchObject({ apkUrl: null, apkVersionCode: null, apkNotBefore: null });
  });
});
