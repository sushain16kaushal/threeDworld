import { Accent, ctaClass } from "@/components/site/Heading";
import WhileOffer from "@/components/site/WhileOffer";
import { FAST_DELIVERY, OFFER, STARTING_PRICE } from "@/lib/engagement";
import { isOfferOn } from "@/lib/server/offer";

/**
 * "Your idea. Your wallpaper. In 3D." The band has the picture's own background color, so the
 * picture runs into it. From lg the text sits on the picture's empty left side; below that it is
 * above a taller version. On /custom it is the page's hero (page).
 */
export default async function CustomBanner({ page = false }: { page?: boolean }) {
  const Title = page ? "h1" : "h2";
  const offer = await isOfferOn();
  const label = (
    <p className="text-fluid-base font-semibold text-rust">
      {FAST_DELIVERY ? "Custom wallpapers in 24 hours" : "Custom wallpapers"}
    </p>
  );
  return (
    <section className="w-full bg-[#f9ebde]">
      <div className="container-main relative">
        <div className="pt-[clamp(2rem,4vw,4rem)] lg:absolute lg:z-10 lg:inset-y-0 lg:left-0 lg:flex lg:w-[43%] lg:flex-col lg:justify-center lg:px-[clamp(0rem,1.5vw,1.5rem)] lg:pb-[8%]">
          {offer ? (
            <WhileOffer after={label}>
              <p className="mb-3 w-fit rounded-[3px] bg-rust px-3 py-1.5 text-fluid-base leading-snug font-semibold text-white">
                {OFFER.title}, extended till {OFFER.lastDay}
              </p>
            </WhileOffer>
          ) : (
            label
          )}
          <Title className="mt-2 max-w-[14ch] font-serif text-fluid-h2 leading-[1.08] font-bold tracking-[-0.02em] text-ink xl:text-[clamp(2.75rem,3.6vw,4.5rem)]">
            <span className="block">Your idea. </span>
            <span className="block">Your wallpaper. </span>
            <Accent>In 3D.</Accent>
          </Title>
          <p className="mt-4 max-w-[42ch] text-fluid-base leading-relaxed text-body">
            Tell us what you want to see on your phone: a memory, a pet, a place, a name. We turn it into a 3D depth
            wallpaper made only for you.
          </p>
          <p className="mt-4 max-w-[42ch] text-fluid-base font-semibold text-ink">
            Starting at{" "}
            {offer ? (
              <WhileOffer after={STARTING_PRICE}>
                <s className="font-normal text-soft">{STARTING_PRICE}</s> {OFFER.price}
              </WhileOffer>
            ) : (
              STARTING_PRICE
            )}
            .{" "}
            {FAST_DELIVERY ? "On your phone within 24 hours of payment." : "Share your idea and get a price on WhatsApp."}
          </p>
          <div className="mt-6">
            <a href={page ? "#request" : "/custom"} className={ctaClass}>
              Continue on WhatsApp
            </a>
          </div>
        </div>
        <picture>
          <source media="(min-width: 1024px)" srcSet="/images/custom-banner-wide.webp" width={1672} height={941} />
          <img
            src="/images/custom-banner-tall.webp"
            width={1122}
            height={962}
            alt="A phone whose moonlit mountain wallpaper reaches out of the screen, with a couple sitting in front of it"
            loading={page ? "eager" : "lazy"}
            className="mx-auto h-auto w-full max-w-xl [mask-image:linear-gradient(to_right,transparent,black_6%,black_93%,transparent)] lg:mr-0 lg:max-w-[1400px]"
          />
        </picture>
      </div>
    </section>
  );
}
