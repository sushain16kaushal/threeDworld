import { jsonWithEtag, unavailable } from "@/lib/server/app-api";
import { shaderPayload } from "@/lib/server/shader";

/**
 * Public: the current parallax.frag for the Android app (address, SHA-256) and how to set its
 * uniforms, so a new shader-only effect needs no new APK. `version` is also the ETag, and the
 * shaderVersion of /api/sync-state.
 */
export async function GET(request: Request) {
  // Only the file read is caught: Next.js stops a prerender by throwing where the request is read.
  const payload = await shaderPayload().catch((e) => {
    console.error("shader:", e);
    return null;
  });
  if (!payload) return unavailable();
  return jsonWithEtag(request, payload, payload.version);
}
