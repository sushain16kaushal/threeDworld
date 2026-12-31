import { cleanCode } from "@/lib/referral";
import { requireAdmin } from "@/lib/server/auth";
import { insertMember, listTeam } from "@/lib/server/engagement";
import { badRequest, str } from "@/lib/server/validate";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await listTeam());
}

/** Adds a team member with their own link. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await request.json().catch(() => null);
  const name = str(b?.name, 60);
  if (!name) return badRequest("Enter a name.");
  const code = cleanCode(b.code);
  if (!code) return badRequest("The link name can have a-z, 0-9 and single dashes, up to 30 characters.");
  if (!(await insertMember(name, code))) return badRequest(`"${code}" is already taken. Choose another link name.`);
  return Response.json(await listTeam());
}
