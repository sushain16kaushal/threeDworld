import { isUnavailable, jsonWithEtag, packsPayload, unavailable } from "@/lib/server/app-api";
import { getPublicSiteData } from "@/lib/server/data";

/**
 * Public: every published wallpaper as a pack, for the Android app's sync. The app downloads
 * a pack when it is new or its updatedAt changed, and drops packs no longer listed.
 * `version` is also the ETag, and the packsVersion of /api/sync-state.
 */
export async function GET(request: Request) {
  const data = await getPublicSiteData();
  if (isUnavailable(data)) return unavailable();
  const payload = packsPayload(data);
  return jsonWithEtag(request, payload, payload.version);
}
