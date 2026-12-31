import { requireAdmin } from "@/lib/server/auth";
import { UUID_RE, deleteMember, listTeam, setMemberActive } from "@/lib/server/engagement";
import { badRequest } from "@/lib/server/validate";

/** Pauses a member's link, or turns it on again. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/team/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await request.json().catch(() => null);
  if (!UUID_RE.test(id) || typeof b?.active !== "boolean") return badRequest("Invalid request.");
  await setMemberActive(id, b.active);
  return Response.json(await listTeam());
}

/** Only a member without requests: otherwise those would lose their name. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/team/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return badRequest("Invalid request.");
  if (!(await deleteMember(id))) return badRequest("This member has requests. Pause the link instead.");
  return Response.json(await listTeam());
}
