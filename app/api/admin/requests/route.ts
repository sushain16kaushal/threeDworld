import { requireAdmin } from "@/lib/server/auth";
import { listRequests } from "@/lib/server/engagement";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await listRequests());
}
