"use client";

import { useEffect, useRef, useState } from "react";
import DepthViewer from "@/components/DepthViewer";
import { MotionController } from "@/lib/motion";
import { previewDepthUrl, previewImageUrl, previewLoopUrl, type SiteWallpaper } from "@/lib/site";
import { useMotionInput } from "@/lib/useMotionInput";

/**
 * A live wallpaper filling its parent: the mouse moves it on desktop, tilting moves it on a
 * phone. Stops drawing while scrolled off screen. Preview only: no settings, and only the
 * low-resolution, watermarked files (lib/site.ts), never the originals.
 */
export default function PhoneViewer({ wallpaper, className }: { wallpaper: SiteWallpaper; className?: string }) {
  const [motion] = useState(() => new MotionController());
  const { source, requestPermission, touchHandlers } = useMotionInput(motion);
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: "100px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`touch-none select-none ${className ?? "absolute inset-0"}`} {...touchHandlers}>
      <DepthViewer
        className="absolute inset-0"
        imageUrl={previewImageUrl(wallpaper.imageUrl)}
        depthUrl={previewDepthUrl(wallpaper.depthUrl)}
        // Watermarked like the image: it's the same picture, and lines up with it.
        bgUrl={wallpaper.bgUrl ? previewImageUrl(wallpaper.bgUrl) : null}
        loopUrl={wallpaper.loopUrl ? previewLoopUrl(wallpaper.loopUrl) : null}
        imageAspect={wallpaper.width / wallpaper.height}
        config={wallpaper.config}
        motion={motion}
        paused={!visible}
      />
      {source === "needs-permission" && (
        <button
          onClick={requestPermission}
          className="absolute inset-x-0 bottom-[8%] mx-auto w-fit rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-ink-950 shadow-lg"
        >
          Enable tilt
        </button>
      )}
    </div>
  );
}
