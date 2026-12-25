import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG } from "@/lib/server/data";
import { UUID_RE, deletePoll, listPolls, setPollActive } from "@/lib/server/engagement";
import { badRequest } from "@/lib/server/validate";

/** Closes the poll, or runs it again in place of the current one. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/polls/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await request.json().catch(() => null);
  if (!UUID_RE.test(id) || typeof b?.active !== "boolean") return badRequest("Invalid request.");
  await setPollActive(id, b.active);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listPolls());
}

/** Deletes the poll and its votes. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/polls/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return badRequest("Invalid request.");
  await deletePoll(id);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listPolls());
}
