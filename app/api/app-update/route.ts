import { connection } from "next/server";
import { appRelease, isUnavailable, unavailable } from "@/lib/server/app-api";
import { getPublicSiteData } from "@/lib/server/data";

/** Until a release is published. The app sees no versionCode, so it offers nothing. */
const NO_RELEASE = {
  versionCode: null,
  versionName: null,
  apkUrl: null,
  apkSize: null,
  apkSha256: null,
  notBefore: null,
  releaseNotes: null,
  forceUpdate: false,
};

/**
 * Public: the latest APK, for the Android app's update check (dialog + notification).
 * The app offers it when versionCode is higher than its own and notBefore has passed, and
 * installs only a download that matches apkSha256.
 * Set in /admin (APK & site); saving there expires the cache at once (SITE_TAG).
 */
export async function GET() {
  // Answer per request (not a build-time copy); the data itself still comes from the cache.
  await connection();
  const data = await getPublicSiteData();
  if (isUnavailable(data)) return unavailable();
  // The CDN must not keep an old answer after an admin save.
  return Response.json(appRelease(data.settings) ?? NO_RELEASE, { headers: { "Cache-Control": "no-store" } });
}
