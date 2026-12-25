"use client";

import { useSyncExternalStore } from "react";
import { OFFER, offerOn } from "@/lib/engagement";

/** Tells an open page when the offer ends (a second late, so the clock is surely past it). */
function subscribe(onEnd: () => void) {
  const timer = setTimeout(onEnd, Math.min(Math.max(OFFER.end - Date.now(), 0) + 1000, 2 ** 31 - 1));
  return () => clearTimeout(timer);
}

/** `rendered`: whether the server rendered the page with the offer (isOfferOn). */
export const useOffer = (rendered: boolean) =>
  useSyncExternalStore(
    subscribe,
    () => rendered && offerOn(),
    () => rendered,
  );

/** Shows its children until the offer ends, then `after`. For pages rendered with the offer. */
export default function WhileOffer({ children, after = null }: { children: React.ReactNode; after?: React.ReactNode }) {
  return useOffer(true) ? children : after;
}
