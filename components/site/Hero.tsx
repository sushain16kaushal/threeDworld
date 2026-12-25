import ApkButton from "@/components/site/ApkButton";
import PhoneFrame from "@/components/site/PhoneFrame";
import PhoneViewer from "@/components/site/PhoneViewer";
import { previewImageUrl, type SiteSettings, type SiteWallpaper } from "@/lib/site";

/** On phones both buttons share one row, down to 320px wide. */
const inRow = "max-sm:flex-auto max-sm:px-2 max-sm:text-[clamp(0.8rem,4.1vw,1.1rem)]";

/**
 * Headline and calls to action on the left; on the right the hero wallpaper, live, in a phone
 * standing on a soft blurred copy of itself.
 */
export default function Hero({ featured, settings }: { featured: SiteWallpaper | null; settings: SiteSettings }) {
  return (
    <section className="py-[clamp(1.75rem,4vw,4rem)]">
      <div className="container-main grid items-center gap-x-[clamp(2rem,4vw,5rem)] gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h1 className="max-w-[14ch] font-serif text-fluid-h1 leading-[1.05] font-bold tracking-[-0.02em] text-ink text-balance">
            Your home screen, with <span className="text-rust">depth.</span>
          </h1>
          <p className="mt-[clamp(1rem,2vw,1.75rem)] max-w-[52ch] text-fluid-lg leading-relaxed text-body">
            Auradepth brings 3D depth live wallpapers to your Android phone. Rich, layered scenes that move with a
            natural parallax when you tilt your device.
          </p>
          <div className="mt-[clamp(1.5rem,3vw,2.5rem)] flex gap-2 sm:flex-wrap sm:gap-3">
            <ApkButton settings={settings} label="Download for Android" size="lg" className={inRow} />
            <a
              href="#wallpapers"
              className={`inline-flex min-h-13 items-center justify-center rounded-[3px] border-[1.5px] border-ink px-[1.6em] text-fluid-lg font-semibold whitespace-nowrap text-ink transition hover:bg-ink hover:text-cream ${inRow}`}
            >
              See wallpapers
            </a>
          </div>
        </div>

        <div>
          <div className="relative isolate grid aspect-[4/5] place-items-center overflow-hidden rounded-[4px] bg-cream-deep sm:aspect-[5/4] lg:aspect-[4/3.3]">
            {featured && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit resizes it */}
                <img
                  src={previewImageUrl(featured.thumbUrl, 400)}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 -z-10 h-full w-full scale-125 object-cover blur-2xl saturate-125"
                />
                <span aria-hidden className="absolute inset-0 -z-10 bg-ink/15" />
              </>
            )}
            <PhoneFrame className="h-[88%]">
              {featured ? (
                <PhoneViewer wallpaper={featured} />
              ) : (
                <div className="grid h-full place-items-center bg-ink text-cream/80">Coming soon</div>
              )}
            </PhoneFrame>
          </div>
          <p className="mt-3 text-fluid-sm text-soft">
            <span className="[@media(pointer:coarse)]:hidden">Live preview: move your mouse to look around</span>
            <span className="hidden [@media(pointer:coarse)]:inline">Live preview: tilt your phone to look around</span>
            {featured && <> · {featured.title}</>}
          </p>
        </div>
      </div>
    </section>
  );
}
