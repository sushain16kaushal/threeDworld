import "server-only";
import { SITE_URL } from "@/lib/seo";

/** Where APKs may be hosted, besides this website's own domain. */
const GITHUB_RELEASES = "/deepika020405/3Ddemoproject/releases/download/";

export const SHA256_RE = /^[0-9a-fA-F]{64}$/;

/** Apps offer a new release this long after it was published. */
export const RELEASE_DELAY_MS = 5 * 60 * 1000;

const bareHost = (host: string) => host.replace(/^www\./, "");

/** The normalized APK link, or an error to show in the dashboard. */
export function checkApkUrl(input: string): { url: string } | { error: string } {
  // Compared after parsing, so "/../" or "user@host" tricks can't pass as an allowed prefix.
  const url = URL.canParse(input) ? new URL(input) : null;
  if (url?.protocol !== "https:") return { error: "The APK link must start with https://" };
  const plain = !url.username && !url.password && !url.port && !/%2f|%5c/i.test(url.pathname);
  const onGitHub = url.hostname === "github.com" && url.pathname.startsWith(GITHUB_RELEASES);
  const onOurSite = bareHost(url.hostname) === bareHost(new URL(SITE_URL).hostname);
  if (!plain || !(onGitHub || onOurSite)) {
    return { error: `The APK link must be on https://github.com${GITHUB_RELEASES} or on this website.` };
  }
  if (!/\.apk$/i.test(url.pathname)) return { error: "The APK link must point to an .apk file." };
  return { url: url.href };
}

/** Whether the file can be downloaded right now: HEAD, or one byte with GET where HEAD isn't allowed. */
export async function isApkReachable(url: string): Promise<boolean> {
  const request = (init: RequestInit) =>
    fetch(url, { ...init, redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(10_000) });
  try {
    let res = await request({ method: "HEAD" });
    if (res.status === 403 || res.status === 405) {
      res = await request({ headers: { Range: "bytes=0-0" } });
      await res.body?.cancel(); // a server that ignores Range would send the whole file
    }
    return res.ok;
  } catch {
    return false; // timeout, DNS, refused, too many redirects
  }
}
