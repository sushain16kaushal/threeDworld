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
  await updateSettings({ apkUrl, apkVersion: str(body.apkVersion, 40) || null, apkSize: str(body.apkSize, 40) || null });
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await getSettings());
}
