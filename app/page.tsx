import type { Metadata, Viewport } from "next";
import ApkButton from "@/components/site/ApkButton";
import Collection from "@/components/site/Collection";
import CustomBanner from "@/components/site/CustomBanner";
import DepthLayers from "@/components/site/DepthLayers";
import FeedbackForm from "@/components/site/FeedbackForm";
import { Accent, SectionTitle } from "@/components/site/Heading";
import Hero from "@/components/site/Hero";
import OpenButton from "@/components/site/OpenButton";
import Poll from "@/components/site/Poll";
import RememberRef from "@/components/site/RememberRef";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader, { type NavLink } from "@/components/site/SiteHeader";
import WhileOffer from "@/components/site/WhileOffer";
import { OFFER } from "@/lib/engagement";
import type { WallpaperConfig } from "@/lib/motion";
import { REVIEWS } from "@/lib/reviews";
import { landingJsonLd } from "@/lib/seo";
import { getPublicSiteData } from "@/lib/server/data";
import { isOfferOn } from "@/lib/server/offer";
import { getPublicExtras } from "@/lib/server/engagement";
import { categoryLabel, previewImageUrl, type SiteWallpaper } from "@/lib/site";

/** Here and not in the layout, so the admin pages don't claim to be this page. */
export const metadata: Metadata = { alternates: { canonical: "/" } };

export const viewport: Viewport = { themeColor: "#f6eee3" };

/** The animated effects shown in "Living scenes", each with the wallpaper that uses it most. */
const SCENES: { key: keyof WallpaperConfig; label: string; icon: React.ReactNode }[] = [
  { key: "rain", label: "Rain", icon: <IconRain /> },
  { key: "fog", label: "Fog", icon: <IconCloud /> },
  { key: "fireflies", label: "Fireflies", icon: <IconSparkle /> },
  { key: "leaves", label: "Falling leaves", icon: <IconLeaf /> },
  { key: "stars", label: "Shooting stars", icon: <IconStar /> },
  { key: "surf", label: "Waves", icon: <IconWaves /> },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "What are 3D depth wallpapers?",
    a: "They are live wallpapers built from an image and a depth map, which records how near or far each part of the scene is. As you tilt your phone, near objects move more than distant ones, so a flat picture looks three-dimensional.",
  },
  {
    q: "How do I install the APK?",
    a: "Tap Download APK on your Android phone and open the file when it finishes. If Android asks, allow installing apps from your browser, then tap Install.",
  },
  {
    q: "Does it drain my battery?",
    a: "Auradepth stops drawing whenever your home screen is hidden, and calm scenes only redraw while your phone is moving. Scenes with constant effects, like rain, draw at a modest frame rate.",
  },
  {
    q: "Which phones are supported?",
    a: "Android phones. Every wallpaper is framed for your screen's shape, from compact phones to tall ones, so the subject stays in view.",
  },
  {
    q: "How do I set a live wallpaper?",
    a: "Open Auradepth, pick a wallpaper and tap to set it. Android shows its live wallpaper preview; confirm there and your home screen comes to life.",
  },
  {
    q: "Are new wallpapers added regularly?",
    a: "Yes. New scenes are added to the collection over time and appear in the app without reinstalling it.",
  },
  {
    q: "Why do the previews on this site have a watermark?",
    a: "The website shows small, watermarked previews. The app uses the full-quality wallpapers.",
  },
];

/**
 * The public site: one page. Wallpapers and the APK link come from the admin dashboard
 * (cached; an admin change refreshes it). Live previews only, no settings.
 */
export default async function Home() {
  const [{ wallpapers, settings }, extras, offer] = await Promise.all([getPublicSiteData(), getPublicExtras(), isOfferOn()]);
  const reviews = [...REVIEWS, ...extras.reviews];
  const featured = wallpapers.find((w) => w.featured) ?? wallpapers[0] ?? null;

  const categories = [...new Set(wallpapers.map((w) => w.category))].map((id) => {
    const items = wallpapers.filter((w) => w.category === id);
    return { id, count: items.length, cover: items[0] };
  });
  const scenes = SCENES.map((s) => ({ ...s, wallpaper: strongest(wallpapers, s.key) })).filter(
    (s): s is typeof s & { wallpaper: SiteWallpaper } => s.wallpaper != null,
  );
  // "Look into the picture" and the download band: a calm landscape if there is one.
  const nature = wallpapers.filter((w) => w.category === "nature");
  const lookImage = nature[0] ?? wallpapers.find((w) => w.id !== featured?.id) ?? featured;
  const ctaImage = nature[1] ?? lookImage;

  const links: NavLink[] = [
    { href: "#top", label: "Home" },
    { href: "#wallpapers", label: "Wallpapers" },
    { href: "/custom", label: "Custom" },
    { href: "#how", label: "How it works" },
    ...(reviews.length ? [{ href: "#reviews", label: "Reviews" }] : []),
    { href: "#faq", label: "FAQ" },
  ];
  const notice = [
    "Live 3D wallpapers for Android",
    wallpapers.length ? `${wallpapers.length} wallpapers` : null,
    categories.length > 1 ? `${categories.length} collections` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const jsonLd = landingJsonLd({ settings, faq: FAQ, image: featured && previewImageUrl(featured.imageUrl) });

  return (
    <div id="top" className="theme-paper relative flex flex-1 flex-col overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <RememberRef />
      <SiteHeader
        settings={settings}
        links={links}
        notice={
          offer ? (
            <WhileOffer after={notice}>
              <a href="/custom" className="underline underline-offset-4">
                {OFFER.notice}
              </a>
            </WhileOffer>
          ) : (
            notice
          )
        }
      />
      <main className="flex-1">
        <Hero featured={featured} settings={settings} />

        {/* Feature strip */}
        <section aria-label="Highlights">
          <div className="container-main">
            <ul className="grid grid-cols-2 border-y border-ink/20 md:grid-cols-4">
              <Feature icon={<IconLayers />}>Real depth maps</Feature>
              <Feature icon={<IconRain />}>Live rain and fog</Feature>
              <Feature icon={<IconPhone />}>Fits every phone</Feature>
              <Feature icon={<IconBattery />}>Battery friendly</Feature>
            </ul>
          </div>
        </section>

        <section id="wallpapers" className="scroll-mt-(--nav-h)">
          <div className="container-main py-[clamp(2rem,4vw,4rem)]">
            <Collection wallpapers={wallpapers} />
          </div>
        </section>

        <CustomBanner />

        {lookImage && (
          <section>
            <div className="container-main grid items-center gap-x-[clamp(2rem,4vw,5rem)] gap-y-6 py-[clamp(2rem,4vw,4rem)] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
              <img
                src={previewImageUrl(lookImage.imageUrl, 1200)}
                alt={`${lookImage.title}, a 3D depth wallpaper from Auradepth`}
                loading="lazy"
                className="aspect-[16/10] w-full rounded-[4px] object-cover object-[50%_40%]"
              />
              <div>
                <SectionTitle>
                  Look into the <Accent>picture.</Accent>
                </SectionTitle>
                <p className="mt-4 max-w-[52ch] text-fluid-lg leading-relaxed text-body">
                  Each wallpaper is built with a depth map, which separates the scene into layers: foreground,
                  midground and background. When you tilt your phone, these layers move at different speeds, creating a
                  real 3D depth effect.
                </p>
              </div>
            </div>
          </section>
        )}

        <section id="how" className="scroll-mt-(--nav-h)">
          <div className="container-main border-t border-ink/20 py-[clamp(1rem,2vw,2rem)]">
            {featured && <DepthLayers wallpaper={featured} />}
          </div>
        </section>

        <section>
          <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
            <SectionTitle>
              Three steps to <Accent>get started.</Accent>
            </SectionTitle>
            <ol className="mt-[clamp(1.25rem,2.5vw,2rem)] grid gap-y-6 md:grid-cols-3 md:divide-x md:divide-ink/20">
              <Step n="01" title="Install the app">
                Download the APK and install Auradepth on your Android phone.
              </Step>
              <Step n="02" title="Choose your wallpaper">
                Browse the collections inside the app and pick the scene you like.
              </Step>
              <Step n="03" title="Tilt and enjoy">
                Tilt your phone and watch the layers move with a smooth parallax.
              </Step>
            </ol>
          </div>
        </section>

        {scenes.length > 0 && (
          <section>
            <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
              <SectionTitle>
                Living <Accent>scenes.</Accent>
              </SectionTitle>
              <ul className="mt-[clamp(1.25rem,2.5vw,2rem)] grid grid-cols-2 gap-x-[clamp(0.6rem,1.1vw,1.25rem)] gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
                {scenes.map((s) => (
                  <li key={s.key}>
                    <OpenButton preview={s.wallpaper.id} label={`${s.label}: preview ${s.wallpaper.title}`} className="group block w-full">
                      <span className="block aspect-[4/3] overflow-hidden rounded-[6px] bg-cream-deep">
                        {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
                        <img
                          src={previewImageUrl(s.wallpaper.thumbUrl, 400)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                      </span>
                      <span className="mt-2.5 flex items-center justify-center gap-2 text-fluid-sm font-semibold text-ink">
                        <span className="h-5 w-5 text-ink">{s.icon}</span>
                        {s.label}
                      </span>
                    </OpenButton>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {categories.length > 1 && (
          <section aria-label="Collections">
            <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
              <ul
                className="grid gap-[clamp(0.75rem,1.4vw,1.5rem)] sm:grid-cols-2 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]"
                style={{ "--n": Math.min(categories.length, 5) } as React.CSSProperties}
              >
                {categories.map((c) => (
                  <li key={c.id}>
                    <OpenButton category={c.id} className="group relative block aspect-[5/2] w-full lg:aspect-[4/3] overflow-hidden rounded-[6px] bg-ink text-left">
                      {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
                      <img
                        src={previewImageUrl(c.cover.imageUrl, 800)}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover object-[50%_45%] transition duration-500 group-hover:scale-105"
                      />
                      <span className="absolute inset-0 bg-linear-to-t from-black/80 via-black/30 to-transparent" />
                      <span className="absolute bottom-[clamp(0.9rem,1.6vw,1.5rem)] left-[clamp(1rem,1.8vw,1.75rem)]">
                        <span className="block font-serif text-fluid-h3 leading-none font-bold text-white">{categoryLabel(c.id)}</span>
                        <span className="mt-1.5 block text-fluid-base text-white/90">
                          {c.count} {c.count === 1 ? "wallpaper" : "wallpapers"}
                        </span>
                      </span>
                    </OpenButton>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {extras.poll && (
          <section id="poll" className="scroll-mt-(--nav-h)">
            <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
              {/* key: a new poll starts fresh */}
              <Poll key={extras.poll.id} poll={extras.poll} />
            </div>
          </section>
        )}

        {reviews.length > 0 && (
          <section id="reviews" className="scroll-mt-(--nav-h)">
            <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
              <SectionTitle>
                What users <Accent>say.</Accent>
              </SectionTitle>
              <ul className="mt-[clamp(1.25rem,2.5vw,2rem)] grid gap-[clamp(0.75rem,1.4vw,1.5rem)] md:grid-cols-3">
                {reviews.map((r, i) => (
                  <li key={i} className="rounded-[6px] border border-ink/20 bg-white/40 p-[clamp(1.25rem,2vw,2rem)]">
                    <p className="font-semibold text-ink">{r.name}</p>
                    <p className="mt-1 text-rust" aria-label={`${r.rating} out of 5 stars`}>
                      {"★".repeat(r.rating)}
                      <span className="text-ink/25">{"★".repeat(5 - r.rating)}</span>
                    </p>
                    <p className="mt-3 max-w-[65ch] text-fluid-base leading-relaxed text-body">&ldquo;{r.quote}&rdquo;</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section id="feedback" className="scroll-mt-(--nav-h)">
          <div className="container-main grid gap-x-[clamp(2rem,4vw,5rem)] gap-y-6 border-t border-ink/20 py-[clamp(2rem,4vw,4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <SectionTitle>
                Tell us what you <Accent>think.</Accent>
              </SectionTitle>
              <p className="mt-4 max-w-[42ch] text-fluid-lg leading-relaxed text-body">
                What do you like, and what should we fix? We read every message.
              </p>
            </div>
            <FeedbackForm />
          </div>
        </section>

        <section id="faq" className="scroll-mt-(--nav-h)">
          <div className="container-main border-t border-ink/20 py-[clamp(2rem,4vw,4rem)]">
            <SectionTitle>
              Frequently asked <Accent>questions.</Accent>
            </SectionTitle>
            <div className="mt-[clamp(1rem,2vw,1.75rem)] max-w-5xl border-t border-ink/25">
              {FAQ.map((f) => (
                <details key={f.q} className="group border-b border-ink/25">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-fluid-base font-semibold text-ink hover:text-rust [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span aria-hidden className="text-[1.4em] leading-none font-normal text-rust group-open:hidden">
                      +
                    </span>
                    <span aria-hidden className="hidden text-[1.4em] leading-none font-normal text-rust group-open:inline">
                      &minus;
                    </span>
                  </summary>
                  <p className="max-w-[65ch] pb-4 text-fluid-base leading-relaxed text-body">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="download" className="scroll-mt-(--nav-h)">
          <div className="container-main border-t border-ink/20 pt-[clamp(2rem,4vw,4rem)]">
            <div className="grid items-center gap-x-[clamp(1.5rem,3vw,3rem)] gap-y-6 xl:grid-cols-[auto_auto_minmax(0,1fr)]">
              <h2 className="max-w-[16ch] font-serif text-fluid-h2 leading-[1.1] font-bold tracking-[-0.015em] text-ink">
                Pick up your phone. Watch it <Accent>move.</Accent>
              </h2>
              <div className="flex flex-col items-start gap-2 xl:items-center xl:border-l xl:border-ink/25 xl:pl-[clamp(1.5rem,3vw,3rem)]">
                <ApkButton settings={settings} size="lg" />
                {(settings.apkVersion || settings.apkSize) && (
                  <p className="text-fluid-sm text-soft">
                    {[settings.apkVersion && `v${settings.apkVersion.replace(/^v/i, "")}`, settings.apkSize].filter(Boolean).join(" · ")}
                  </p>
                )}
              </div>
              {ctaImage && (
                // eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it
                <img
                  src={previewImageUrl(ctaImage.imageUrl, 900)}
                  alt=""
                  loading="lazy"
                  className="aspect-[16/7] w-full rounded-t-[6px] object-cover object-[50%_35%] [mask-image:linear-gradient(to_right,transparent,black_35%)] max-xl:aspect-[16/6] max-xl:[mask-image:linear-gradient(to_bottom,transparent,black_35%)]"
                />
              )}
            </div>
          </div>
        </section>
      </main>

      <SiteFooter settings={settings} links={[...links, { href: "#feedback", label: "Feedback" }]} />
    </div>
  );
}

/** The wallpaper using an effect the most (above a faint trace), if any does. */
function strongest(wallpapers: SiteWallpaper[], key: keyof WallpaperConfig) {
  let best: SiteWallpaper | null = null;
  for (const w of wallpapers) {
    const v = w.config[key] as number;
    if (v > 0.05 && (!best || v > (best.config[key] as number))) best = w;
  }
  return best;
}

function Feature({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex flex-col items-center gap-2.5 px-3 py-[clamp(1rem,2vw,1.75rem)] text-center text-fluid-base font-semibold text-ink border-ink/20 even:border-l max-md:[&:nth-child(n+3)]:border-t md:[&:not(:first-child)]:border-l">
      <span className="h-[clamp(1.75rem,2.2vw,2.25rem)] w-[clamp(1.75rem,2.2vw,2.25rem)] text-rust">{icon}</span>
      {children}
    </li>
  );
}

function Step({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <li className="md:px-[clamp(1.25rem,2.5vw,2.5rem)] md:first:pl-0">
      <span className="font-serif text-fluid-h3 font-bold text-rust">{n}</span>
      <h3 className="mt-1 font-serif text-fluid-h3 font-bold text-ink">{title}</h3>
      <p className="mt-2 max-w-[40ch] text-fluid-base leading-relaxed text-body">{children}</p>
    </li>
  );
}

// ---------- Icons (24 × 24 line icons, currentColor) ----------

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-full w-full">
      {children}
    </svg>
  );
}
function IconLayers() {
  return (
    <Svg>
      <path d="m12 2.5 9.5 4.75L12 12 2.5 7.25z" />
      <path d="m2.5 12 9.5 4.75L21.5 12" />
      <path d="m2.5 16.75 9.5 4.75 9.5-4.75" />
    </Svg>
  );
}
function IconRain() {
  return (
    <Svg>
      <path d="M4 14.9A7 7 0 1 1 15.7 8h1.8a4.5 4.5 0 0 1 2.5 8.2" />
      <path d="M8 14v5M12 16v5M16 14v5" />
    </Svg>
  );
}
function IconCloud() {
  return (
    <Svg>
      <path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z" />
    </Svg>
  );
}
function IconPhone() {
  return (
    <Svg>
      <rect x="6" y="2" width="12" height="20" rx="2.5" />
      <path d="M11 18.5h2" />
    </Svg>
  );
}
function IconBattery() {
  return (
    <Svg>
      <rect x="2" y="7" width="17" height="10" rx="2" />
      <path d="M22 11v2" />
      <path d="M5.5 10.5v3M8.5 10.5v3" />
    </Svg>
  );
}
function IconSparkle() {
  return (
    <Svg>
      <path d="M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6z" />
      <path d="M19 15.5v3M17.5 17h3M5 16.5v2M4 17.5h2" />
    </Svg>
  );
}
function IconLeaf() {
  return (
    <Svg>
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10Z" />
      <path d="M2 21c0-3 1.9-5.4 5.1-6" />
    </Svg>
  );
}
function IconStar() {
  return (
    <Svg>
      <path d="M12 2.5l2.9 5.9 6.6 1-4.8 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.8-4.6 6.6-1z" />
    </Svg>
  );
}
function IconWaves() {
  return (
    <Svg>
      <path d="M2 7c.6.5 1.2 1 2.5 1C7 8 7 6 9.5 6c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
      <path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
      <path d="M2 17c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1" />
    </Svg>
  );
}
