import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG } from "@/lib/server/data";
import { UUID_RE, deleteFeedback, listFeedback, setFeedbackApproved } from "@/lib/server/engagement";
import { badRequest } from "@/lib/server/validate";

/** Shows the feedback as a review on the website, or takes it off. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/feedback/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await request.json().catch(() => null);
  if (!UUID_RE.test(id) || typeof b?.approved !== "boolean") return badRequest("Invalid request.");
  if (!(await setFeedbackApproved(id, b.approved))) return badRequest("The sender didn't allow showing this on the website.");
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listFeedback());
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/feedback/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  if (!UUID_RE.test(id)) return badRequest("Invalid request.");
  await deleteFeedback(id);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listFeedback());
}
