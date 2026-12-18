"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import PhoneFrame from "@/components/site/PhoneFrame";
import PhoneViewer from "@/components/site/PhoneViewer";
import { categoryLabel, previewImageUrl, type SiteWallpaper } from "@/lib/site";
import type { WallpaperConfig } from "@/lib/motion";

/** The animated effects a wallpaper uses, as short tags. */
const EFFECT_TAGS: [keyof WallpaperConfig, string][] = [
  ["spin", "Spinning disk"],
  ["fall", "Waterfall"],
  ["glass", "Rain on glass"],
  ["wind", "Wind"],
  ["petals", "Sakura petals"],
  ["ripple", "Ripples"],
  ["traffic", "Sky traffic"],
  ["flicker", "Flickering lights"],
  ["drift", "Drifting sky"],
  ["dust", "Floating dust"],
  ["rain", "Rain"],
  ["leaves", "Falling leaves"],
  ["fireflies", "Fireflies"],
  ["stars", "Stars"],
  ["surf", "Waves"],
  ["sparkle", "Sparkle"],
  ["glow", "Neon glow"],
  ["fog", "Fog"],
];
const effectsOf = (c: WallpaperConfig) => EFFECT_TAGS.filter(([k]) => (c[k] as number) > 0.05).map(([, label]) => label);

/**
 * Mouse only: the card leans toward the pointer and a soft glare follows it. Writes CSS
 * variables (--rx, --ry, --gx, --gy) instead of React state, so moving the mouse never re-renders.
 */
const MAX_TILT = 10; // degrees
const tiltOn = (e: React.PointerEvent<HTMLElement>) => {
  if (e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width; // 0..1
  const y = (e.clientY - r.top) / r.height;
  el.style.setProperty("--ry", `${(x - 0.5) * 2 * MAX_TILT}deg`);
  el.style.setProperty("--rx", `${(0.5 - y) * 2 * MAX_TILT}deg`);
  el.style.setProperty("--gx", `${x * 100}%`);
  el.style.setProperty("--gy", `${y * 100}%`);
  el.style.setProperty("--glare", "1");
};
const tiltOff = (e: React.PointerEvent<HTMLElement>) => {
  const el = e.currentTarget;
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
  el.style.setProperty("--glare", "0");
};

/** How many wallpapers "All" shows before "Show all": fills whole rows at 2, 3 and 4 columns. */
const INITIAL_COUNT = 12;

/** lg and up: the live phone sits next to the grid. Below: tapping opens a full-screen preview. */
const wideQuery = "(min-width: 1024px)";
const useIsWide = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(wideQuery);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(wideQuery).matches,
    () => false,
  );

export default function Gallery({ wallpapers }: { wallpapers: SiteWallpaper[] }) {
  const categories = useMemo(() => [...new Set(wallpapers.map((w) => w.category))], [wallpapers]);
  const [category, setCategory] = useState<string | null>(null);
  const shown = category ? wallpapers.filter((w) => w.category === category) : wallpapers;
  /** "All" starts with the first INITIAL_COUNT; a collection always shows everything. */
  const [showAll, setShowAll] = useState(false);
  const limited = !category && !showAll && shown.length > INITIAL_COUNT;
  const visible = limited ? shown.slice(0, INITIAL_COUNT) : shown;
  const [activeId, setActiveId] = useState(wallpapers[0]?.id);
  const active = wallpapers.find((w) => w.id === activeId) ?? wallpapers[0];
  const isWide = useIsWide();
  /** Phones: the wallpaper open full screen. */
  const [openId, setOpenId] = useState<string | null>(null);
  const open = wallpapers.find((w) => w.id === openId) ?? null;

  if (!wallpapers.length) {
    return <p className="text-fluid-base text-copy">New wallpapers are on their way.</p>;
  }

  const pick = (id: string) => {
    setActiveId(id);
    if (!isWide) setOpenId(id);
  };

  return (
    <>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Collections">
        <Chip active={category === null} onClick={() => setCategory(null)}>
          All
        </Chip>
        {categories.map((c) => (
          <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
            {categoryLabel(c)}
          </Chip>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-[clamp(1.5rem,3vw,3.5rem)] grid-cols-1 lg:grid-cols-[minmax(260px,0.42fr)_minmax(0,1fr)]">
        {/* Live phone (lg+) */}
        {isWide && active && (
          <div className="hidden flex-col items-center lg:flex">
            {/* Whole panel fits one screen: phone (2.17 × width) + title and tags (~8rem)
                + 1.5rem above and below must fit under the navbar. */}
            <PhoneFrame className="w-[clamp(170px,calc((100svh_-_var(--nav-h)_-_11rem)_*_0.46),clamp(250px,21vw,400px))]">
              <PhoneViewer key={active.id} wallpaper={active} />
            </PhoneFrame>
            <h3 className="mt-5 font-display text-fluid-h3 font-bold">{active.title}</h3>
            <Tags wallpaper={active} className="mt-2 justify-center" />
          </div>
        )}

        <ul className="grid grid-cols-2 gap-[clamp(0.75rem,1.4vw,1.5rem)] sm:grid-cols-3 xl:grid-cols-4 3xl:grid-cols-5">
          {visible.map((w) => (
            <li key={w.id} className="[perspective:900px]">
              <button
                onClick={() => pick(w.id)}
                onPointerMove={tiltOn}
                onPointerLeave={tiltOff}
                aria-pressed={isWide ? w.id === active?.id : undefined}
                className={`group block w-full [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] overflow-hidden rounded-2xl text-left ring-2 transition-[transform,box-shadow] duration-300 ease-out will-change-transform hover:duration-100 focus-visible:outline-none ${
                  isWide && w.id === active?.id
                    ? "ring-aura-cyan shadow-[0_0_30px_-6px_rgb(56_200_255/0.7)]"
                    : "ring-white/10 hover:ring-white/35 focus-visible:ring-aura-cyan"
                }`}
              >
                <span className="relative block aspect-[9/16] overflow-hidden bg-ink-800">
                  {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
                  <img
                    src={previewImageUrl(w.thumbUrl, 400)}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  {/* Glare that follows the mouse */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_var(--gx,50%)_var(--gy,50%),rgb(255_255_255/0.22),transparent_55%)] opacity-[var(--glare,0)] transition-opacity duration-300"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 via-black/40 to-transparent p-3 pt-10">
                    <span className="block truncate text-fluid-base font-semibold text-white">{w.title}</span>
                    <span className="block text-fluid-sm text-white/80">{categoryLabel(w.category)}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
          {limited && (
            <li className="col-span-full flex justify-center pt-[clamp(0.5rem,1.5vw,1.5rem)]">
              <button
                onClick={() => setShowAll(true)}
                className="min-h-11 rounded-full bg-white/5 px-6 text-fluid-base font-semibold text-copy ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-aura-cyan"
              >
                Show all {shown.length} wallpapers
              </button>
            </li>
          )}
        </ul>
      </div>

      {open && !isWide && <FullScreenPreview wallpaper={open} list={shown} onChange={setOpenId} onClose={() => setOpenId(null)} />}
    </>
  );
}

function FullScreenPreview({
  wallpaper,
  list,
  onChange,
  onClose,
}: {
  wallpaper: SiteWallpaper;
  list: SiteWallpaper[];
  onChange: (id: string) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const i = Math.max(0, list.findIndex((w) => w.id === wallpaper.id));
  const step = (d: number) => onChange(list[(i + d + list.length) % list.length].id);

  return (
    <div role="dialog" aria-modal="true" aria-label={wallpaper.title} className="fixed inset-0 z-50 bg-black">
      <PhoneViewer key={wallpaper.id} wallpaper={wallpaper} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-linear-to-b from-black/70 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <p className="truncate font-display text-fluid-lg font-bold">{wallpaper.title}</p>
          <p className="text-fluid-sm text-white/80">Tilt your phone to look around</p>
        </div>
        <button onClick={onClose} className="min-h-11 rounded-full bg-white/15 px-4 text-fluid-sm font-semibold backdrop-blur">
          Close
        </button>
      </div>
      {list.length > 1 && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-linear-to-t from-black/70 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button onClick={() => step(-1)} className="min-h-11 rounded-full bg-white/15 px-5 text-fluid-sm font-semibold backdrop-blur">
            Previous
          </button>
          <span className="text-fluid-sm text-white/80">
            {i + 1} / {list.length}
          </span>
          <button onClick={() => step(1)} className="min-h-11 rounded-full bg-white/15 px-5 text-fluid-sm font-semibold backdrop-blur">
            Next
          </button>
        </div>
      )}
    </div>
  );
}

function Tags({ wallpaper, className = "" }: { wallpaper: SiteWallpaper; className?: string }) {
  const tags = effectsOf(wallpaper.config);
  if (!tags.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1.5 ${className}`}>
      {tags.map((t) => (
        <li key={t} className="rounded-full bg-white/8 px-2.5 py-1 text-fluid-sm text-copy ring-1 ring-white/10">
          {t}
        </li>
      ))}
    </ul>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-11 rounded-full px-5 text-fluid-sm font-semibold transition ${
        active ? "bg-aura text-white shadow-[0_6px_24px_-8px_rgb(91_109_255/0.9)]" : "bg-white/5 text-copy ring-1 ring-white/15 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}
