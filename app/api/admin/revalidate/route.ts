import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG } from "@/lib/server/data";

/**
 * Expires the landing page cache. For changes made outside the dashboard, which can't
 * expire it themselves: scripts/site/upload-packs.mjs calls this after adding wallpapers.
 */
export async function POST() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json({ ok: true });
}
