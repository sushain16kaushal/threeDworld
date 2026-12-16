import bcrypt from "bcryptjs";
import { setSessionCookie } from "@/lib/server/auth";
import { findAdmin, touchAdminLogin } from "@/lib/server/data";
import { str } from "@/lib/server/validate";

/** A hash to compare against when the email is unknown, so both cases take the same time. */
const DUMMY_HASH = "$2b$12$GHcaiPtObyVHNuIt2UFhqOH8eiOWPXXqQZCvoDrwllC09DaivHr92";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const email = str(body.email).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  const admin = email ? await findAdmin(email) : null;
  const ok = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);
  if (!admin || !ok) {
    await new Promise((r) => setTimeout(r, 500)); // slows down password guessing
    return Response.json({ error: "Wrong email or password." }, { status: 401 });
  }
  await touchAdminLogin(admin.id);
  await setSessionCookie(admin.email);
  return Response.json({ ok: true });
}
