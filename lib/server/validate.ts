import "server-only";
import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";

/** Numbers allowed outside the usual 0..10. */
const RANGES: Partial<Record<keyof WallpaperConfig, [number, number]>> = {
  spinAngle: [-90, 90],
  wipeRefreezeSec: [0.5, 60],
  wipeRadius: [0.01, 0.3],
  burstLifeSec: [0.1, 10],
  burstChargeMs: [100, 10000],
};

/**
 * A config from the admin, checked key by key against DEFAULT_CONFIG: unknown keys are
 * dropped, numbers must be finite and inside a sane range, and points and boxes (subject,
 * spinArea, ...) must have as many numbers as the default, each 0..1. Returns null if anything is wrong.
 */
export function parseConfig(input: unknown): WallpaperConfig | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(DEFAULT_CONFIG)) {
    const v = src[key] ?? def;
    if (typeof def === "number") {
      const [min, max] = RANGES[key as keyof WallpaperConfig] ?? [0, 10];
      if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) return null;
      out[key] = v;
    } else if (typeof def === "boolean") {
      if (typeof v !== "boolean") return null;
      out[key] = v;
    } else if (key === "fit") {
      if (v !== "smart" && v !== "cover") return null;
      out[key] = v;
    } else if (Array.isArray(def)) {
      const ok = (n: unknown) => typeof n === "number" && n >= 0 && n <= 1;
      if (!Array.isArray(v) || v.length !== def.length || !v.every(ok)) return null;
      out[key] = v;
    }
  }
  return out as WallpaperConfig;
}

export const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Only files on this account's ImageKit endpoint may be saved. */
export function isOurImageKitUrl(url: unknown): url is string {
  const endpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT?.replace(/\/+$/, "");
  return typeof url === "string" && !!endpoint && url.startsWith(endpoint + "/");
}

export const badRequest = (error: string) => Response.json({ error }, { status: 400 });
