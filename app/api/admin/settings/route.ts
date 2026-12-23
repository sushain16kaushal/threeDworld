import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { RELEASE_DELAY_MS, SHA256_RE, checkApkUrl, isApkReachable } from "@/lib/server/apk";
import { SITE_TAG, getSettings, updateSettings } from "@/lib/server/data";
import { badRequest, str } from "@/lib/server/validate";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await getSettings());
}

/**
 * Saves the APK release. It goes live only complete (link, version name and code, SHA-256) and
 * once the file answers. A higher version code is a new release; the same one edits the current
 * release (notes, or a mistyped link or hash). An empty link takes the release down.
 */
export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return badRequest("Invalid request.");

  const details = {
    apkVersion: str(body.apkVersion, 40) || null,
    apkSize: str(body.apkSize, 40) || null,
    apkReleaseNotes: str(body.apkReleaseNotes, 2000) || null,
    apkForceUpdate: body.apkForceUpdate === true,
  };
  const link = str(body.apkUrl, 1000);
  const sha256 = str(body.apkSha256).toLowerCase();
  // A number or a numeric string (form inputs); empty means "not set".
  const rawCode = typeof body.apkVersionCode === "string" ? body.apkVersionCode.trim() : body.apkVersionCode;
  const hasCode = rawCode !== "" && rawCode != null;

  if (!link) {
    if (hasCode || sha256) return badRequest("Add the APK link, or clear the version code and SHA-256 too.");
    await updateSettings({ ...details, apkUrl: null, apkVersionCode: null, apkSha256: null, apkNotBefore: null });
  } else {
    const checked = checkApkUrl(link);
    if ("error" in checked) return badRequest(checked.error);
    const apkUrl = checked.url;
    const apkVersionCode = hasCode ? Number(rawCode) : NaN;
    if (!Number.isInteger(apkVersionCode) || apkVersionCode < 1 || apkVersionCode > 2100000000) {
      return badRequest("The version code must be a whole number, 1 or more.");
    }
    if (!details.apkVersion) return badRequest("Add the version name, like 1.1.4.");
    if (!SHA256_RE.test(sha256)) return badRequest("The SHA-256 must be 64 characters, 0-9 and a-f.");

    const current = await getSettings();
    if (current.apkVersionCode && apkVersionCode < current.apkVersionCode) {
      return badRequest(`The version code must be higher than the current release's (${current.apkVersionCode}).`);
    }
    if (!(await isApkReachable(apkUrl))) {
      return badRequest("The APK can't be downloaded from this link right now. Check that the release is public, then save again.");
    }
    // A corrected link or hash counts as published again: the new notBefore also changes the
    // /api/sync-state ETag, so phones that already saw the wrong one ask again.
    const sameFile =
      current.apkVersionCode === apkVersionCode && current.apkUrl === apkUrl && current.apkSha256 === sha256;
    const apkNotBefore =
      (sameFile && current.apkNotBefore) || new Date(Date.now() + RELEASE_DELAY_MS).toISOString();
    await updateSettings({ ...details, apkUrl, apkVersionCode, apkSha256: sha256, apkNotBefore });
  }
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await getSettings());
}
