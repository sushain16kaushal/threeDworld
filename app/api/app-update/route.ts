import { connection } from "next/server";
import { getPublicSiteData } from "@/lib/server/data";

/**
 * Public: the latest APK, for the Android app's update check (dialog + notification).
 * The app offers the update when versionCode is higher than its own BuildConfig.VERSION_CODE.
 * Set in /admin (APK & site); saving there expires the cache at once (SITE_TAG).
 */
export async function GET() {
  // Answer per request (not a build-time copy); the data itself still comes from the cache.
  await connection();
  const { settings } = await getPublicSiteData();
  return Response.json(
    {
      versionCode: settings.apkVersionCode,
      versionName: settings.apkVersion,
      apkUrl: settings.apkUrl,
      apkSize: settings.apkSize,
      releaseNotes: settings.apkReleaseNotes,
      forceUpdate: settings.apkForceUpdate,
      updatedAt: settings.updatedAt,
    },
    // The CDN must not keep an old answer after an admin save.
    { headers: { "Cache-Control": "no-store" } },
  );
}
