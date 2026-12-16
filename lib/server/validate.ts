import "server-only";
import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";

/**
 * A config from the admin, checked key by key against DEFAULT_CONFIG: unknown keys are
 * dropped, numbers must be finite and inside a sane range. Returns null if anything is wrong.
 */
export function parseConfig(input: unknown): WallpaperConfig | null {
  if (!input || typeof input !== "object") return null;
  const src = input as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(DEFAULT_CONFIG)) {
    const v = src[key] ?? def;
    if (typeof def === "number") {
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > 10) return null;
      out[key] = v;
    } else if (typeof def === "boolean") {
      if (typeof v !== "boolean") return null;
      out[key] = v;
    } else if (key === "fit") {
      if (v !== "smart" && v !== "cover") return null;
      out[key] = v;
    } else if (key === "subject") {
      if (!Array.isArray(v) || v.length !== 4 || !v.every((n) => typeof n === "number" && n >= 0 && n <= 1)) return null;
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
