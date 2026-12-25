import { requireAdmin } from "@/lib/server/auth";
import { getAppActivity } from "@/lib/server/engagement";

/** The Android app's own feedback and polls, for the dashboard. Read-only. */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await getAppActivity());
}
