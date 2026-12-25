"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PreviewClient, { type EditorPack } from "@/app/preview/PreviewClient";
import { api } from "@/lib/admin";
import { originalUrl, resizedUrl, type SiteWallpaper } from "@/lib/site";
import type { WallpaperConfig } from "@/lib/motion";

/** The tuning tool (same as /preview) on the website's wallpapers, with Save to website. */
export default function EditorClient() {
  const [wallpapers, setWallpapers] = useState<SiteWallpaper[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<SiteWallpaper[]>("/api/admin/wallpapers").then(setWallpapers, (e) => setError(e.message));
  }, []);

  // Built once per load: PreviewClient keeps its own edited configs per wallpaper.
  const packs = useMemo<EditorPack[] | null>(
    () =>
      wallpapers?.map((w) => ({
        id: w.id,
        title: w.published ? w.title : `${w.title} (${w.isPrivate ? "private" : "hidden"})`,
        width: w.width,
        height: w.height,
        files: {
          image: originalUrl(w.imageUrl),
          depth: originalUrl(w.depthUrl),
          thumb: resizedUrl(w.thumbUrl, 200),
          bg: w.bgUrl ? originalUrl(w.bgUrl) : null,
          loop: w.loopUrl, // as uploaded (no image transformations on a video)
        },
        config: w.config,
      })) ?? null,
    [wallpapers],
  );

  if (!packs) {
    return <main className="grid flex-1 place-items-center p-6 text-copy">{error ?? "Loading..."}</main>;
  }

  const save = async (id: string, config: WallpaperConfig) => {
    await api(`/api/admin/wallpapers/${id}`, "PATCH", { config });
  };

  return (
    <PreviewClient
      packs={packs}
      heading="Wallpaper editor"
      headerLink={
        <Link href="/admin" className="shrink-0 rounded-full px-3 py-1 text-sm text-white/70 ring-1 ring-white/15 hover:text-white">
          Dashboard
        </Link>
      }
      onSave={save}
    />
  );
}
