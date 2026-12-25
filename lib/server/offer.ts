import "server-only";
import { cacheLife } from "next/cache";
import { OFFER, offerOn } from "@/lib/engagement";

/**
 * Whether the pages are rendered with the offer. They are cached, so the cache ends with the offer:
 * after that it is gone from the HTML and from link previews. In the browser, WhileOffer hides it on time.
 */
export async function isOfferOn() {
  "use cache";
  const left = Math.floor((OFFER.end - Date.now()) / 1000);
  if (left <= 0) {
    cacheLife("max");
    return false;
  }
  // At least 10 minutes: an entry that expires in under 5 can't be part of a prerendered page.
  cacheLife({ stale: 300, revalidate: 300, expire: Math.max(left, 600) });
  return offerOn();
}
