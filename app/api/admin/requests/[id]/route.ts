import { STATUSES, type RequestStatus } from "@/lib/engagement";
import { requireAdmin } from "@/lib/server/auth";
import { UUID_RE, deleteRequest, listRequests, updateRequest } from "@/lib/server/engagement";
import { badRequest, str } from "@/lib/server/validate";

/** Changes the status or the admin's note. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/requests/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await request.json().catch(() => null);
  if (!UUID_RE.test(id) || !b || typeof b !== "object") return badRequest("Invalid request.");
  const patch: { status?: RequestStatus; note?: string } = {};
  if ("status" in b) {
    if (typeof b.status !== "string" || !Object.hasOwn(STATUSES, b.status)) return badRequest("Unknown status.");
    patch.status = b.status as RequestStatus;
  }
  if ("note" in b) patch.note = str(b.note, 1000);
  await updateRequest(id, patch);
  return Response.json(await listRequests());
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/requests/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return badRequest("Invalid request.");
  await deleteRequest(id);
  return Response.json(await listRequests());
}
