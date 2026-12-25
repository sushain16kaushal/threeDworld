import { revalidateTag } from "next/cache";
import { requireAdmin } from "@/lib/server/auth";
import { SITE_TAG } from "@/lib/server/data";
import { insertPoll, listPolls } from "@/lib/server/engagement";
import { badRequest, str } from "@/lib/server/validate";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  return Response.json(await listPolls());
}

/** Starts a new poll. The running one is closed; its votes stay. */
export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  const b = await request.json().catch(() => null);
  const question = str(b?.question, 120);
  if (!question) return badRequest("Write the question.");
  const options: string[] = (Array.isArray(b.options) ? b.options : []).map((o: unknown) => str(o, 40)).filter(Boolean);
  if (options.length < 2 || options.length > 8) return badRequest("Add 2 to 8 options.");
  if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return badRequest("Two options are the same.");
  await insertPoll(question, options);
  revalidateTag(SITE_TAG, { expire: 0 });
  return Response.json(await listPolls());
}
