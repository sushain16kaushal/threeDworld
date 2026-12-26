import { appRelease, isUnavailable, jsonWithEtag, packsPayload, unavailable } from "@/lib/server/app-api";
import { getPublicSiteData } from "@/lib/server/data";
import { shaderPayload } from "@/lib/server/shader";

/**
 * Public: the Android app's cheap "did anything change?" check. A new packsVersion means
 * fetch /api/packs; a new shaderVersion, /api/shader; an appVersionCode above the installed one,
 * /api/app-update. An unchanged state costs one empty 304.
 */
export async function GET(request: Request) {
  const data = await getPublicSiteData();
  if (isUnavailable(data)) return unavailable();
  const release = appRelease(data.settings);
  // Without the shader the packs must still sync: null means "keep the shader you have".
  const shader = await shaderPayload().catch((e) => {
    console.error("sync-state shader:", e);
    return null;
  });
  return jsonWithEtag(request, {
    packsVersion: packsPayload(data).version,
    shaderVersion: shader?.version ?? null,
    appVersionCode: release?.versionCode ?? null,
    notBefore: release?.notBefore ?? null,
  });
}
