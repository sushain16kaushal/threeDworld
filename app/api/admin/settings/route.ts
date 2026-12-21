import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG, getSettings, updateSettings } from "@/lib/server/data";
import { badRequest, str } from "@/lib/server/validate";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await getSettings());
}

export async function PUT(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const apkUrl = str(body.apkUrl, 1000) || null;
  if (apkUrl && !/^https:\/\/\S+$/.test(apkUrl)) return badRequest("The APK link must start with https://");
  // A number or a numeric string (form inputs); empty means "not set".
  const rawCode = typeof body.apkVersionCode === "string" ? body.apkVersionCode.trim() : body.apkVersionCode;
  const apkVersionCode = rawCode === "" || rawCode == null ? null : Number(rawCode);
  if (apkVersionCode !== null && (!Number.isInteger(apkVersionCode) || apkVersionCode < 1 || apkVersionCode > 2100000000)) {
    return badRequest("The version code must be a whole number, 1 or more.");
  }
  await updateSettings({
    apkUrl,
    apkVersion: str(body.apkVersion, 40) || null,
    apkSize: str(body.apkSize, 40) || null,
    apkVersionCode,
    apkReleaseNotes: str(body.apkReleaseNotes, 2000) || null,
    apkForceUpdate: body.apkForceUpdate === true,
  });
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await getSettings());
}
