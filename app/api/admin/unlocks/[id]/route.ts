import { requireAdmin } from "@/lib/server/auth";
import { listUnlocks, resetDevices, updateUnlock } from "@/lib/server/unlock";
import { badRequest } from "@/lib/server/validate";

/** Changes the code of a private wallpaper (by wallpaper id): active, maxDevices, or resetDevices: true. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/unlocks/[id]">) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const { id } = await ctx.params;
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return badRequest("Invalid request.");
  const patch: { active?: boolean; maxDevices?: number } = {};
  if (typeof b.active === "boolean") patch.active = b.active;
  if ("maxDevices" in b) {
    if (!Number.isInteger(b.maxDevices) || b.maxDevices < 1 || b.maxDevices > 20) return badRequest("Allow 1 to 20 phones.");
    patch.maxDevices = b.maxDevices;
  }
  await updateUnlock(id, patch);
  if (b.resetDevices === true) await resetDevices(id);
  return Response.json(await listUnlocks());
}
