/** Unlock codes of private wallpapers: what the dashboard and the server share. */

/** Crockford's base 32: no I, L, O or U, so a code read aloud or typed by hand still works. */
export const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * A typed code in the form it is stored, AURA-XXXX-XXXX. Case, spaces and dashes don't matter,
 * the AURA is optional, and look-alikes are read as the digit (O as 0, I and L as 1).
 */
export function normalizeCode(input: string): string | null {
  let s = input.toUpperCase().replace(/[\s-]/g, "");
  if (s.length === 12 && s.startsWith("AURA")) s = s.slice(4);
  s = s.replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 8 || [...s].some((c) => !CODE_ALPHABET.includes(c))) return null;
  return `AURA-${s.slice(0, 4)}-${s.slice(4)}`;
}

/** Ids of private wallpapers: random, so they say nothing about the customer. */
export const PRIVATE_ID_RE = /^custom-[0-9a-f]{12}$/;
export const newPrivateId = () => `custom-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;

export const DEFAULT_MAX_DEVICES = 2;

/** A private wallpaper's code, for the dashboard. */
export type Unlock = {
  code: string;
  wallpaperId: string;
  maxDevices: number;
  /** Phones that have used it. */
  devices: number;
  active: boolean;
  createdAt: string;
  requestId: string | null;
  customerName: string | null;
  customerWhatsapp: string | null;
};
