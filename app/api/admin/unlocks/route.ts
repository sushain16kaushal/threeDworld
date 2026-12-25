import { requireAdmin } from "@/lib/server/auth";
import { listUnlocks } from "@/lib/server/unlock";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await listUnlocks());
}
