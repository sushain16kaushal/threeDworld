import { DEFAULT_CONFIG, type WallpaperConfig } from "@/lib/motion";

/** A wallpaper as the website uses it (a row of the `wallpapers` table). Safe for the browser. */
export type SiteWallpaper = {
  id: string;
  title: string;
  category: string;
  width: number;
  height: number;
  imageUrl: string;
  depthUrl: string;
  thumbUrl: string;
  /** The background layer (bg.webp, `npm run bg`), if it has one. */
  bgUrl: string | null;
  /** The video loop (loop.mp4, VIDEO_LOOPS.md), if it has one. */
  loopUrl: string | null;
  config: WallpaperConfig;
  published: boolean;
  featured: boolean;
  /** Made for one customer: only an unlock code opens it (lib/unlock.ts). Never published. */
  isPrivate: boolean;
  sortOrder: number;
  /** Lowest Android versionCode that can show it (it needs something native in the app). null = all. */
  minAppVersionCode: number | null;
  /** Last change (ISO time). The Android app re-downloads a pack when this changes. */
  updatedAt: string;
};

export type SiteSettings = {
  apkUrl: string | null;
  apkVersion: string | null;
  apkSize: string | null;
  /** The APK's versionCode: the Android app offers the update when this is higher than its own. */
  apkVersionCode: number | null;
  /** SHA-256 of the APK, 64 lowercase hex digits: the app checks its download against it. */
  apkSha256: string | null;
  /** Apps offer the release from this time on (ISO time). Set by the server on publish, read-only. */
  apkNotBefore: string | null;
  apkReleaseNotes: string | null;
  /** The app's update dialog has no "Later" button. */
  apkForceUpdate: boolean;
  /** Last save (ISO time), read-only. */
  updatedAt: string | null;
};

export const EMPTY_SETTINGS: SiteSettings = {
  apkUrl: null,
  apkVersion: null,
  apkSize: null,
  apkVersionCode: null,
  apkSha256: null,
  apkNotBefore: null,
  apkReleaseNotes: null,
  apkForceUpdate: false,
  updatedAt: null,
};

/** What the landing page needs, in one cached read. */
export type PublicSiteData = { wallpapers: SiteWallpaper[]; settings: SiteSettings };

/** Fills keys a stored config may lack (added after it was saved). */
export const withDefaults = (config: Partial<WallpaperConfig> | null | undefined): WallpaperConfig => ({
  ...DEFAULT_CONFIG,
  ...config,
});

const CATEGORY_LABELS: Record<string, string> = { cybercity: "Cybercity", water: "Water", nature: "Nature" };
export const categoryLabel = (c: string) => CATEGORY_LABELS[c] ?? c.charAt(0).toUpperCase() + c.slice(1);

const isImageKit = (url: string) => url.startsWith("https://ik.imagekit.io/") || url.includes(".imagekit.io/");

/**
 * The exact uploaded file. Without this ImageKit re-encodes images for the browser, and a
 * lossy depth map breaks the parallax (seen: a 230 KB depth.png served as a 14 KB webp).
 */
export const originalUrl = (url: string) => (isImageKit(url) ? `${url}?tr=orig-true` : url);

/** A resized copy for thumbnails (ImageKit only; other URLs pass through). */
export const resizedUrl = (url: string, width: number) => (isImageKit(url) ? `${url}?tr=w-${width}` : url);

// ---------- Public previews: low resolution + watermark ----------
// The public site never loads the full-quality files (only the admin editor does, with
// originalUrl). ImageKit burns the watermark into the pixels, so a file saved from the
// browser's network tab carries it too, not just a screenshot.

/** Width of the live previews' image and depth map: sharp in a phone frame, not print-worthy. */
export const PREVIEW_WIDTH = 720;

/**
 * "Auradepth" twice, sized to the image width: small and clear at the top center (the phone
 * crops the sides, never the top), and large and faint across the middle so cropping the top
 * off doesn't remove it.
 */
const watermark = (width: number) => {
  const small = Math.round(width * 0.042);
  const big = Math.round(width * 0.117);
  const top = Math.round(width * 0.15); // clear of the punch-hole camera in the phone frame
  return (
    `l-text,i-Auradepth,fs-${small},co-FFFFFF,al-5,tg-b,pa-${top}_0_0_0,lfo-top,l-end` +
    `:l-text,i-Auradepth,fs-${big},co-FFFFFF,al-3,tg-b,lfo-center,l-end`
  );
};

/** The wallpaper image for public pages: resized, compressed and watermarked. */
export const previewImageUrl = (url: string, width = PREVIEW_WIDTH) =>
  isImageKit(url) ? `${url}?tr=w-${width},q-78:${watermark(width)}` : url;

/**
 * The video loop for public pages: resized and watermarked like the image, with the large faint
 * mark only (ImageKit doesn't document two text layers on a video). ImageKit makes this copy on
 * the first request, and meanwhile would send the original: ov-redirect_false makes it answer
 * 202 instead, the video fails to load and the viewer keeps showing the still.
 */
export const previewLoopUrl = (url: string, width = PREVIEW_WIDTH) =>
  isImageKit(url)
    ? `${url}?tr=w-${width}:l-text,i-Auradepth,fs-${Math.round(width * 0.117)},co-FFFFFF4D,tg-b,lfo-center,l-end:ov-redirect_false`
    : url;

/**
 * The depth map for public pages: resized, but still a lossless 8-bit PNG. Without lo-true
 * ImageKit squeezes it into a palette (seen: 19 grey levels), which makes the parallax step.
 */
export const previewDepthUrl = (url: string, width = PREVIEW_WIDTH) =>
  isImageKit(url) ? `${url}?tr=w-${width},f-png,lo-true` : url;

/** id from a title: "Neon Street 2" → "neon-street-2". */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

export const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
