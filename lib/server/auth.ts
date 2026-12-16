import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from "@/lib/server/jwt";

export async function setSessionCookie(email: string) {
  (await cookies()).set(SESSION_COOKIE, await signSession(email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** The logged-in admin's email, or null. Every admin API route checks this itself. */
export async function currentAdmin() {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For admin route handlers: the admin's email, or a 401 response to return. */
export async function requireAdmin(): Promise<{ email: string } | { response: Response }> {
  const email = await currentAdmin();
  return email ? { email } : { response: Response.json({ error: "Not logged in." }, { status: 401 }) };
}
