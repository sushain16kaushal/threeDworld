"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import PhoneFrame from "@/components/site/PhoneFrame";
import PhoneViewer from "@/components/site/PhoneViewer";
import { categoryLabel, previewImageUrl, type SiteWallpaper } from "@/lib/site";

/**
 * The collection: category tabs and a grid of thumbnails. Choosing one opens its live preview
 * (in a phone on lg+, full screen on phones and tablets).
 *
 * Other parts of the page (the effect tiles, the category cards) open a preview or a category
 * through these window events, so they can stay simple links/buttons:
 */
export const PREVIEW_EVENT = "auradepth:preview"; // detail: wallpaper id
export const CATEGORY_EVENT = "auradepth:category"; // detail: category id

/**
 * "All" starts with whole rows only, fewer on small screens (CSS, so no layout jump):
 * 8 below md (4 rows of 2), 16 below lg (4 rows of 4), 24 from lg (6 or 8 columns).
 */
const hiddenUntilShowAll = (i: number) => (i >= 24 ? "hidden" : i >= 16 ? "max-lg:hidden" : i >= 8 ? "max-md:hidden" : "");
const showAllButton = (n: number) => (n > 24 ? "flex" : n > 16 ? "flex lg:hidden" : n > 8 ? "flex md:hidden" : "hidden");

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

export default function Collection({ wallpapers }: { wallpapers: SiteWallpaper[] }) {
  const categories = useMemo(() => [...new Set(wallpapers.map((w) => w.category))], [wallpapers]);
  const [category, setCategory] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const shown = category ? wallpapers.filter((w) => w.category === category) : wallpapers;
  const limited = !category && !showAll;
  const [openId, setOpenId] = useState<string | null>(null);
  const open = wallpapers.find((w) => w.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);

  // On phones the tabs are one row that scrolls sideways: keep the chosen one in view.
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = tabsRef.current;
    const tab = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !tab) return;
    const shift = tab.getBoundingClientRect().left - row.getBoundingClientRect().left;
    row.scrollLeft += shift - (row.clientWidth - tab.offsetWidth) / 2;
  }, [category]);

  useEffect(() => {
    const onPreview = (e: Event) => setOpenId((e as CustomEvent<string>).detail);
    const onCategory = (e: Event) => {
      setCategory((e as CustomEvent<string>).detail);
      document.getElementById("wallpapers")?.scrollIntoView({ behavior: "smooth" });
    };
    window.addEventListener(PREVIEW_EVENT, onPreview);
    window.addEventListener(CATEGORY_EVENT, onCategory);
    return () => {
      window.removeEventListener(PREVIEW_EVENT, onPreview);
      window.removeEventListener(CATEGORY_EVENT, onCategory);
    };
  }, []);

  if (!wallpapers.length) {
    return <p className="mt-6 text-fluid-base text-body">New wallpapers are on their way.</p>;
  }

  // Inside the preview, previous/next walk the list it was opened from (or all of them).
  const list = open && shown.some((w) => w.id === open.id) ? shown : wallpapers;

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
        <h2 className="font-serif text-fluid-h2 leading-tight font-bold tracking-[-0.015em] text-ink">3D Wallpaper Collection</h2>
        <div ref={tabsRef} className="flex max-w-full border border-ink/25 max-sm:overflow-x-auto max-sm:[scrollbar-width:none] max-sm:*:shrink-0 sm:flex-wrap" role="tablist" aria-label="Collections">
          <Tab active={category === null} onClick={() => setCategory(null)}>
            All
          </Tab>
          {categories.map((c) => (
            <Tab key={c} active={category === c} onClick={() => setCategory(c)}>
              {categoryLabel(c)}
            </Tab>
          ))}
        </div>
      </div>

      <ul className="mt-[clamp(1.25rem,2.5vw,2rem)] grid grid-cols-2 gap-x-[clamp(0.6rem,1.1vw,1.25rem)] gap-y-[clamp(1rem,1.6vw,1.75rem)] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
        {shown.map((w, i) => (
          <li key={w.id} className={limited ? hiddenUntilShowAll(i) : undefined}>
            <button onClick={() => setOpenId(w.id)} className="group block w-full text-left focus-visible:outline-none">
              <span className="relative block aspect-[9/16] overflow-hidden rounded-[6px] bg-cream-deep ring-rust ring-offset-2 ring-offset-cream group-focus-visible:ring-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
                <img
                  src={previewImageUrl(w.thumbUrl, 400)}
                  alt={`${w.title} 3D ${categoryLabel(w.category).toLowerCase()} wallpaper`}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute inset-x-2 bottom-2 rounded-[3px] bg-ink/75 py-1 text-center text-[0.8rem] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                  Preview live
                </span>
              </span>
              <span className="mt-2 line-clamp-2 block text-center text-fluid-sm leading-snug font-semibold text-ink">{w.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {limited && (
        <div className={`mt-8 justify-center ${showAllButton(shown.length)}`}>
          <button
            onClick={() => setShowAll(true)}
            className="min-h-12 rounded-[3px] border-[1.5px] border-ink px-6 text-fluid-base font-semibold text-ink transition hover:bg-ink hover:text-cream"
          >
            Show all {shown.length} wallpapers
          </button>
        </div>
      )}

      {open && <Preview wallpaper={open} list={list} onChange={setOpenId} onClose={close} />}
    </>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-11 min-w-[5.5rem] px-5 text-fluid-sm font-semibold transition ${
        active ? "bg-rust text-white" : "text-ink hover:bg-cream-deep"
      }`}
    >
      {children}
    </button>
  );
}

function Preview({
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
  const isWide = useIsWide();
  const i = Math.max(0, list.findIndex((w) => w.id === wallpaper.id));
  const step = useCallback((d: number) => onChange(list[(i + d + list.length) % list.length].id), [i, list, onChange]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, step]);

  const button = "min-h-11 rounded-[3px] px-5 text-fluid-sm font-semibold";

  if (!isWide) {
    return (
      <div role="dialog" aria-modal="true" aria-label={wallpaper.title} className="fixed inset-0 z-50 bg-black text-white">
        <PhoneViewer key={wallpaper.id} wallpaper={wallpaper} />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-linear-to-b from-black/70 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="min-w-0">
            <p className="truncate font-serif text-fluid-lg font-bold">{wallpaper.title}</p>
            <p className="text-fluid-sm text-white/85">Tilt your phone to look around</p>
          </div>
          <button onClick={onClose} className={`${button} bg-white/15 backdrop-blur`}>
            Close
          </button>
        </div>
        {list.length > 1 && (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-linear-to-t from-black/70 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button onClick={() => step(-1)} className={`${button} bg-white/15 backdrop-blur`}>
              Previous
            </button>
            <span className="text-fluid-sm text-white/85">
              {i + 1} / {list.length}
            </span>
            <button onClick={() => step(1)} className={`${button} bg-white/15 backdrop-blur`}>
              Next
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={wallpaper.title}
      className="fixed inset-0 z-50 grid place-items-center bg-ink/85 p-6 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex items-center gap-[clamp(1.5rem,4vw,4rem)]">
        <PhoneFrame className="h-[min(80svh,820px)]">
          <PhoneViewer key={wallpaper.id} wallpaper={wallpaper} />
        </PhoneFrame>
        <div className="w-[clamp(14rem,20vw,20rem)] text-cream">
          <p className="text-fluid-sm font-semibold tracking-[0.14em] text-[#f0a57f] uppercase">Live preview</p>
          <h3 className="mt-2 font-serif text-fluid-h2 leading-tight font-bold text-white">{wallpaper.title}</h3>
          <p className="mt-3 text-fluid-base leading-relaxed text-cream/90">
            Move your mouse over the phone to look around. On your phone, Auradepth follows your tilt the same way.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            {list.length > 1 && (
              <>
                <button onClick={() => step(-1)} className={`${button} border border-cream/40 hover:bg-white/10`}>
                  Previous
                </button>
                <button onClick={() => step(1)} className={`${button} border border-cream/40 hover:bg-white/10`}>
                  Next
                </button>
              </>
            )}
            <button onClick={onClose} className={`${button} bg-cream text-ink hover:bg-white`}>
              Close
            </button>
          </div>
          {list.length > 1 && (
            <p className="mt-4 text-fluid-sm text-cream/80">
              {i + 1} of {list.length}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
