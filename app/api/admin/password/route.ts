import bcrypt from "bcryptjs";
import { requireAdmin } from "@/lib/server/auth";
import { findAdmin, setAdminPasswordHash } from "@/lib/server/data";
import { badRequest } from "@/lib/server/validate";

/** Changes the logged-in admin's password. Only the bcrypt hash is stored. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const body = await request.json().catch(() => ({}));
  const current = typeof body.current === "string" ? body.current : "";
  const next = typeof body.next === "string" ? body.next : "";
  if (next.length < 8) return badRequest("The new password needs at least 8 characters.");

  const admin = await findAdmin(auth.email);
  if (!admin || !(await bcrypt.compare(current, admin.passwordHash))) {
    return Response.json({ error: "The current password is wrong." }, { status: 403 });
  }
  await setAdminPasswordHash(auth.email, await bcrypt.hash(next, 12));
  return Response.json({ ok: true });
}
