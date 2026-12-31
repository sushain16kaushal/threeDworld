/** Team members' links: /custom?ref=code (any page of the site works). The last link opened gets the credit. */

export const REF_DAYS = 30;
const KEY = "auradepth-ref";
const CODE_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The code as saved, or null if it can't be one. */
export function cleanCode(v: unknown): string | null {
  const code = typeof v === "string" ? v.trim().toLowerCase() : "";
  return code.length <= 30 && CODE_RE.test(code) ? code : null;
}

type Store = Pick<Storage, "getItem" | "setItem">;

/** Remembers the code in a page address, if it has one. */
export function saveRef(search: string, store: Store, now = Date.now()) {
  const code = cleanCode(new URLSearchParams(search).get("ref"));
  if (code) store.setItem(KEY, JSON.stringify({ code, at: now }));
}

/** The remembered code, or null after REF_DAYS. */
export function readRef(store: Store, now = Date.now()): string | null {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? "null");
    return saved && now - saved.at < REF_DAYS * 24 * 60 * 60 * 1000 ? cleanCode(saved.code) : null;
  } catch {
    return null;
  }
}
