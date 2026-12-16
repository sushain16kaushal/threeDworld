import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/server/jwt";

/**
 * Keeps /admin, /preview and the admin API behind the admin login. This is the first gate
 * only: every admin route handler checks the session again (lib/server/auth.ts).
 *
 * PREVIEW_PUBLIC=1 opens /preview without a login: scripts/export-android.mjs sets it on the
 * local server it renders the Android reference frames from.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/admin/login" || pathname === "/api/admin/login") return NextResponse.next();
  if (pathname.startsWith("/preview") && process.env.PREVIEW_PUBLIC === "1") return NextResponse.next();

  const email = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (email) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  const login = new URL("/admin/login", request.url);
  login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/admin/:path*", "/preview/:path*", "/api/admin/:path*"],
};
