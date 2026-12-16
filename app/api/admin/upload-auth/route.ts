import { requireAdmin } from "@/lib/server/auth";
import { uploadAuth } from "@/lib/server/imagekit";

/** A one-time signature for uploading a file from the admin's browser straight to ImageKit. */
export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(uploadAuth(), { headers: { "Cache-Control": "no-store" } });
}
