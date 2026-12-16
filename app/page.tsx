import Image from "next/image";
import ApkButton from "@/components/site/ApkButton";
import DepthLayers from "@/components/site/DepthLayers";
import Gallery from "@/components/site/Gallery";
import Hero from "@/components/site/Hero";
import SiteHeader, { Logo } from "@/components/site/SiteHeader";
import { getPublicSiteData } from "@/lib/server/data";

/**
 * The public site: one page. Wallpapers and the APK link come from the admin dashboard
 * (cached; an admin change refreshes it). Live previews only, no settings.
 */
export default async function Home() {
  const { wallpapers, settings } = await getPublicSiteData();
  const featured = wallpapers.find((w) => w.featured) ?? wallpapers[0] ?? null;
  const collections = new Set(wallpapers.map((w) => w.category)).size;

  return (
    <div id="top" className="relative flex flex-1 flex-col overflow-x-clip bg-background">
      <SiteHeader settings={settings} />
      <main className="flex-1">
        <Hero featured={featured} settings={settings} count={wallpapers.length} collections={collections} />

        <section className="border-y border-white/5 bg-ink-900/60 py-[clamp(3rem,6vw,6rem)]">
          <div className="container-main grid gap-[clamp(1rem,2vw,2rem)] md:grid-cols-3">
            <Feature title="Real depth, not a trick" color="bg-aura-cyan">
              Every wallpaper has its own depth map, so near things move more than far ones, the way your eyes
              expect.
            </Feature>
            <Feature title="Scenes that stay alive" color="bg-aura-violet">
              Rain that falls behind the buildings, drifting fog, fireflies, falling leaves and shooting stars.
            </Feature>
            <Feature title="Made for your screen" color="bg-aura-magenta">
              Smart framing keeps the subject in view on every phone shape, from compact screens to tall ones.
            </Feature>
          </div>
        </section>

        <section id="wallpapers" className="scroll-mt-(--nav-h) py-[clamp(3.5rem,7vw,8rem)]">
          <div className="container-main">
            <SectionHeading eyebrow="The collection" title="Pick a wallpaper and look around">
              Choose any wallpaper to preview it live. On a computer, move your mouse. On a phone, tilt it.
            </SectionHeading>
            <div className="mt-10">
              <Gallery wallpapers={wallpapers} />
            </div>
          </div>
        </section>

        <section id="how" className="scroll-mt-(--nav-h) bg-ink-900/60 py-[clamp(3.5rem,7vw,8rem)]">
          <div className="container-main">
            <SectionHeading eyebrow="How it works" title="Three steps to a living home screen" />
            {featured && (
              <div className="mt-8">
                <DepthLayers wallpaper={featured} />
              </div>
            )}
            <ol className="mt-12 grid gap-[clamp(1rem,2vw,2rem)] md:grid-cols-3">
              <Step n={1} title="Install the app">
                Download the Auradepth APK and install it on your Android phone.
              </Step>
              <Step n={2} title="Choose your wallpaper">
                Browse the collections, unlock the packs you like inside the app and set one in a tap.
              </Step>
              <Step n={3} title="Tilt and enjoy">
                Every time you pick up your phone, the scene shifts in layers as you move it.
              </Step>
            </ol>
          </div>
        </section>

        <section id="download" className="scroll-mt-(--nav-h) py-[clamp(3.5rem,7vw,8rem)]">
          <div className="container-main">
            <div className="glass relative overflow-hidden rounded-[2rem] px-[clamp(1.5rem,5vw,5rem)] py-[clamp(2.5rem,6vw,5.5rem)] text-center">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_0%,rgb(91_80_255/0.35),transparent_70%)]"
              />
              <Image src="/brand/logo-mark.webp" alt="" width={256} height={256} className="relative mx-auto h-auto w-[clamp(72px,8vw,120px)]" />
              <h2 className="relative mx-auto mt-6 max-w-[22ch] font-display text-fluid-h2 leading-tight font-extrabold text-balance">
                Get <span className="text-aura">Auradepth</span> on your phone
              </h2>
              <p className="relative mx-auto mt-4 max-w-[52ch] text-fluid-lg leading-relaxed text-copy">
                Install the app, then browse, unlock and set wallpapers right inside it.
              </p>
              <div className="relative mt-8 flex flex-col items-center gap-3">
                <ApkButton settings={settings} size="lg" />
                <p className="text-fluid-sm text-copy-muted">
                  For Android
                  {settings.apkVersion && <> · Version {settings.apkVersion}</>}
                  {settings.apkSize && <> · {settings.apkSize}</>}
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-10">
        <div className="container-main flex flex-col items-center justify-between gap-6 text-fluid-sm text-copy-muted md:flex-row">
          <Logo />
          <nav className="flex flex-wrap justify-center gap-x-8 gap-y-2" aria-label="Footer">
            <a href="#wallpapers" className="hover:text-white">Wallpapers</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#download" className="hover:text-white">Download</a>
          </nav>
          <p>© Auradepth. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}

function SectionHeading({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="text-fluid-sm font-semibold tracking-[0.18em] text-aura-cyan uppercase">{eyebrow}</p>
      <h2 className="mt-3 max-w-[24ch] font-display text-fluid-h2 leading-tight font-extrabold text-balance">{title}</h2>
      {children && <p className="mt-4 max-w-[60ch] text-fluid-lg leading-relaxed text-copy">{children}</p>}
    </div>
  );
}

function Feature({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  return (
    <div className="glass rounded-3xl p-[clamp(1.5rem,2.4vw,2.5rem)]">
      <span className={`block h-1.5 w-12 rounded-full ${color}`} />
      <h3 className="mt-5 font-display text-fluid-h3 font-bold">{title}</h3>
      <p className="mt-3 max-w-[65ch] text-fluid-base leading-relaxed text-copy">{children}</p>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="relative rounded-3xl bg-white/[0.03] p-[clamp(1.5rem,2.4vw,2.5rem)] ring-1 ring-white/10">
      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-aura font-display text-xl font-extrabold text-white shadow-[0_8px_24px_-8px_rgb(91_109_255/0.9)]">
        {n}
      </span>
      <h3 className="mt-5 font-display text-fluid-h3 font-bold">{title}</h3>
      <p className="mt-3 max-w-[65ch] text-fluid-base leading-relaxed text-copy">{children}</p>
    </li>
  );
}
