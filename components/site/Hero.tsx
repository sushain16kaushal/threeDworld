import Image from "next/image";
import ApkButton from "@/components/site/ApkButton";
import PhoneFrame from "@/components/site/PhoneFrame";
import PhoneViewer from "@/components/site/PhoneViewer";
import type { SiteSettings, SiteWallpaper } from "@/lib/site";

export default function Hero({
  featured,
  settings,
  count,
  collections,
}: {
  featured: SiteWallpaper | null;
  settings: SiteSettings;
  count: number;
  collections: number;
}) {
  return (
    // On lg+ the hero fills exactly the screen below the navbar (min-h, so nothing is ever clipped:
    // on a very short window or at 200% zoom it simply scrolls). Sizes and gaps there follow the
    // viewport height (svh) as well as its width. Mobile/tablet stack and scroll as before.
    <section className="relative isolate overflow-hidden lg:flex [--hero-gap:1.25rem] lg:min-h-[calc(100svh-var(--nav-h))] lg:items-center lg:[--hero-gap:clamp(0.75rem,2.6svh,2rem)]">
      {/* Full-width glow behind everything */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_75%_40%,rgb(91_80_255/0.28),transparent_70%),radial-gradient(40%_40%_at_10%_10%,rgb(56_200_255/0.12),transparent_70%)]"
      />
      <div className="container-main grid items-center gap-x-10 gap-y-6 pt-[clamp(1.5rem,4vw,4rem)] pb-[clamp(3rem,6vw,7rem)] grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-[clamp(1rem,2.5svh,2rem)]">
        <div className="hero-copy text-center lg:text-left">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-fluid-sm font-medium tracking-wide text-copy lg:mx-0">
            <span className="h-2 w-2 rounded-full bg-aura-cyan shadow-[0_0_10px] shadow-aura-cyan" />
            Live 3D wallpapers for Android
          </p>
          <h1 className="mx-auto mt-(--hero-gap) max-w-[16ch] font-display text-fluid-h1 leading-[1.08] font-extrabold tracking-tight text-balance lg:mx-0 lg:text-fluid-hero">
            Wallpapers that <span className="text-aura">move with you</span>
          </h1>
          <p className="mx-auto mt-(--hero-gap) max-w-[52ch] text-fluid-lg leading-relaxed text-copy lg:mx-0">
            Auradepth turns every wallpaper into a real 3D scene. Tilt your phone and the layers shift, like
            looking through a window into a neon city, a stormy sea or a quiet forest.
          </p>
          <div className="mt-[calc(var(--hero-gap)*1.5)] flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <ApkButton settings={settings} size="lg" />
            <a
              href="#wallpapers"
              className="inline-flex min-h-14 items-center rounded-full px-[1.6em] text-fluid-lg font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5 hover:ring-white/40"
            >
              See wallpapers
            </a>
          </div>
          <dl className="mx-auto mt-[calc(var(--hero-gap)*2)] grid max-w-md grid-cols-3 gap-4 short:hidden lg:mx-0">
            <Stat value={`${count}+`} label="Live wallpapers" />
            <Stat value={String(collections)} label="Collections" />
            <Stat value="3D" label="Real depth" />
          </dl>
        </div>

        {/* Stage: neon ring, the live phone, the podium.
            On lg+ the phone width is the smaller of the width-based size and what the height allows:
            phone (2.17 × width) + podium below it (~0.47 × width) ≈ 2.63 × width, plus caption and padding (5rem). */}
        <div className="relative flex min-w-0 flex-col items-center [--pw:clamp(210px,58vw,290px)] lg:[--pw:clamp(170px,calc((100svh_-_var(--nav-h)_-_5rem)_*_0.38),clamp(260px,23vw,420px))]">
          <Image
            src="/brand/hero-bg.webp"
            alt=""
            width={1672}
            height={941}
            priority
            sizes="(min-width: 1024px) 60vw, 150vw"
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 w-[calc(var(--pw)*3.4)] max-w-none -translate-x-1/2 -translate-y-[58%] [mask-image:radial-gradient(ellipse_44%_56%_at_center,black_78%,transparent_100%)]"
          />
          <div className="hero-phone relative z-10 w-(--pw)">
            <PhoneFrame>
              {featured ? (
                <PhoneViewer wallpaper={featured} />
              ) : (
                <div className="grid h-full place-items-center bg-ink-900 text-copy-muted">Coming soon</div>
              )}
            </PhoneFrame>
          </div>
          <Image
            src="/brand/podium.webp"
            alt=""
            width={1400}
            height={466}
            sizes="(min-width: 1024px) 50vw, 130vw"
            className="pointer-events-none relative z-0 mt-[calc(var(--pw)*-0.2)] w-[calc(var(--pw)*2)] max-w-none"
          />
          <p className="mt-2 text-fluid-sm text-copy-muted short:hidden">
            <span className="[@media(pointer:coarse)]:hidden">Move your mouse to look around</span>
            <span className="hidden [@media(pointer:coarse)]:inline">Tilt your phone to look around</span>
            {featured && <span className="text-copy"> · {featured.title}</span>}
          </p>
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd className="font-display text-fluid-h3 font-bold text-white">{value}</dd>
      <dd className="text-fluid-sm text-copy-muted">{label}</dd>
    </div>
  );
}
