import type { Metadata, Viewport } from "next";
import CustomBanner from "@/components/site/CustomBanner";
import { Accent, SectionTitle } from "@/components/site/Heading";
import RememberRef from "@/components/site/RememberRef";
import RequestForm from "@/components/site/RequestForm";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader, { type NavLink } from "@/components/site/SiteHeader";
import WhileOffer from "@/components/site/WhileOffer";
import { FAST_DELIVERY, OFFER, STARTING_PRICE } from "@/lib/engagement";
import { getPublicSiteData } from "@/lib/server/data";
import { isOfferOn } from "@/lib/server/offer";

const title = "Custom 3D Wallpapers for Android";

export async function generateMetadata(): Promise<Metadata> {
  const price = (await isOfferOn())
    ? `${OFFER.title}, extended till ${OFFER.lastDay}, starting at ${OFFER.price}.`
    : `Starting at ${STARTING_PRICE}.`;
  const description = `Tell us your idea and get a 3D depth live wallpaper made only for you. ${price}`;
  return {
    title,
    description,
    alternates: { canonical: "/custom" },
    openGraph: {
      type: "website",
      siteName: "Auradepth",
      title,
      description,
      url: "/custom",
      images: [{ url: "/images/custom-banner-wide.webp", width: 1672, height: 941 }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/images/custom-banner-wide.webp"] },
  };
}

export const viewport: Viewport = { themeColor: "#f6eee3" };

const LINKS: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/#wallpapers", label: "Wallpapers" },
  { href: "/custom", label: "Custom" },
  { href: "/#how", label: "How it works" },
  { href: "/#faq", label: "FAQ" },
];

const PRICE_TEXT = `Prices start at ${STARTING_PRICE}. We tell you the exact price before you pay anything.`;

const steps = (offer: boolean) => [
  { title: "Share your idea", text: "Fill in the form and send it to us on WhatsApp, with your photos if you have any." },
  {
    title: "Agree on the price",
    text: offer ? (
      <WhileOffer after={PRICE_TEXT}>
        Every price is half off till {OFFER.lastDay}, starting at {OFFER.price}. We tell you the exact price before you
        pay anything.
      </WhileOffer>
    ) : (
      PRICE_TEXT
    ),
  },
  {
    title: "Get it on your phone",
    text: FAST_DELIVERY
      ? "Within 24 hours of your payment and all the details, it's ready in the Auradepth app."
      : "We make it, and you get it in the Auradepth app. The delivery date comes with your price.",
  },
];

/** Custom wallpapers: the pitch, how it works and the request form. */
export default async function CustomPage() {
  const [{ settings }, offer] = await Promise.all([getPublicSiteData(), isOfferOn()]);
  const notice = FAST_DELIVERY ? "Custom 3D wallpapers, made in 24 hours" : "Custom 3D wallpapers, made only for you";
  return (
    <div id="top" className="theme-paper relative flex flex-1 flex-col overflow-x-clip">
      <RememberRef />
      <SiteHeader
        settings={settings}
        links={LINKS}
        home="/"
        notice={offer ? <WhileOffer after={notice}>{OFFER.notice}</WhileOffer> : notice}
      />
      <main className="flex-1">
        <CustomBanner page />

        <section>
          <div className="container-main py-[clamp(2rem,4vw,4rem)]">
            <SectionTitle>
              How it <Accent>works.</Accent>
            </SectionTitle>
            <ol className="mt-[clamp(1.25rem,2.5vw,2rem)] grid gap-y-6 md:grid-cols-3 md:divide-x md:divide-ink/20">
              {steps(offer).map((s, i) => (
                <li key={s.title} className="md:px-[clamp(1.25rem,2.5vw,2.5rem)] md:first:pl-0">
                  <span className="font-serif text-fluid-h3 font-bold text-rust">{i + 1}</span>
                  <h3 className="mt-1 font-serif text-fluid-h3 font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 max-w-[40ch] text-fluid-base leading-relaxed text-body">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="request" className="scroll-mt-(--nav-h)">
          <div className="container-main grid gap-x-[clamp(2rem,4vw,5rem)] gap-y-6 border-t border-ink/20 py-[clamp(2rem,4vw,4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <div>
              <SectionTitle>
                What should we <Accent>make?</Accent>
              </SectionTitle>
              <p className="mt-4 max-w-[42ch] text-fluid-lg leading-relaxed text-body">
                Tell us about it and we&apos;ll reply on WhatsApp with a price.
              </p>
            </div>
            <RequestForm offer={offer} />
          </div>
        </section>
      </main>
      <SiteFooter settings={settings} links={LINKS} home="/" />
    </div>
  );
}
