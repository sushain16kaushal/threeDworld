import { appRelease, isUnavailable, jsonWithEtag, packsPayload, unavailable } from "@/lib/server/app-api";
import { getPublicSiteData } from "@/lib/server/data";

/**
 * Public: the Android app's cheap "did anything change?" check. A new packsVersion means
 * fetch /api/packs; an appVersionCode above the installed one means fetch /api/app-update.
 * An unchanged state costs one empty 304.
 */
export async function GET(request: Request) {
  const data = await getPublicSiteData();
  if (isUnavailable(data)) return unavailable();
  const release = appRelease(data.settings);
  return jsonWithEtag(request, {
    packsVersion: packsPayload(data).version,
    appVersionCode: release?.versionCode ?? null,
    notBefore: release?.notBefore ?? null,
  });
}
