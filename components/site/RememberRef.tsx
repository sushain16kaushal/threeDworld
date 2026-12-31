"use client";

import { useEffect } from "react";
import { saveRef } from "@/lib/referral";

/** Remembers whose link brought this visitor (?ref=), for a custom request they may send later. */
export default function RememberRef() {
  useEffect(() => {
    try {
      saveRef(window.location.search, window.localStorage);
    } catch {
      // Storage is blocked: the request form still reads the address itself.
    }
  }, []);
  return null;
}
