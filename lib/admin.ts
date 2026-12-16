"use client";

import { DEFAULT_CONFIG, minZoom, type WallpaperConfig } from "@/lib/motion";
import { NO_SUBJECT_AREA, detectSubject } from "@/lib/crop";
import { depthGrid, safeMovement } from "@/lib/stretch";

/** fetch for the admin API: JSON in and out, throws the server's error message. */
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (res.status === 401) {
    window.location.href = `/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new Error("Logged out.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status}).`);
  return data as T;
}

// ---------- Files ----------

export const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read this image."));
    img.src = src;
  });

/** Redraws an image at `width` (or its own size) as WebP. */
export async function toWebp(img: HTMLImageElement, width: number, quality: number) {
  const w = Math.min(width, img.naturalWidth);
  const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", quality));
  if (!blob || blob.type !== "image/webp") throw new Error("This browser can't make WebP files. Use Chrome or Edge.");
  return blob;
}

/** Depth map as one byte per pixel (white = near), like the preview and scripts/depth read it. */
export function depthBytes(img: HTMLImageElement) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const ctx = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4];
  return { data, w, h };
}

/**
 * First settings for a new wallpaper, as `npm run depth` + `npm run check:safe --tune` make
 * them: subject box from the depth map, the largest safe movement, and the zoom it needs.
 */
export function initialConfig(depth: HTMLImageElement): WallpaperConfig {
  const { data, w, h } = depthBytes(depth);
  const subject = detectSubject(data, w, h);
  const fit = (subject[2] - subject[0]) * (subject[3] - subject[1]) >= NO_SUBJECT_AREA ? "cover" : "smart";
  // Same sample size as the preview's stress test.
  const sw = 120, sh = Math.round((sw * h) / w);
  const ctx = Object.assign(document.createElement("canvas"), { width: sw, height: sh }).getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(depth, 0, 0, sw, sh);
  const rgba = ctx.getImageData(0, 0, sw, sh).data;
  const small = new Uint8Array(sw * sh);
  for (let i = 0; i < small.length; i++) small[i] = rgba[i * 4];
  const movement = safeMovement(depthGrid(small, sw, sh), DEFAULT_CONFIG.vertical);
  return { ...DEFAULT_CONFIG, fit, subject, movement, zoom: Math.max(DEFAULT_CONFIG.zoom, minZoom(movement)) };
}

type Uploaded = { url: string; fileId: string };

/** Uploads straight from the browser to ImageKit with a one-time signature from our server. */
export async function uploadToImageKit(file: Blob, fileName: string, folder: string): Promise<Uploaded> {
  const auth = await api<{ token: string; expire: number; signature: string; publicKey: string }>("/api/admin/upload-auth");
  const form = new FormData();
  form.append("file", file, fileName);
  form.append("fileName", fileName);
  form.append("folder", folder);
  form.append("useUniqueFileName", "true");
  form.append("publicKey", auth.publicKey);
  form.append("signature", auth.signature);
  form.append("expire", String(auth.expire));
  form.append("token", auth.token);
  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", { method: "POST", body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Upload of ${fileName} failed: ${body.message ?? res.status}`);
  return { url: body.url, fileId: body.fileId };
}
