import { cookies } from "next/headers";
import type { PollState } from "@/lib/engagement";
import { UUID_RE, countVotes, getActivePoll, getChoice, insertVote, ipHash, overLimit, tooMany } from "@/lib/server/engagement";
import { badRequest } from "@/lib/server/validate";

/** A random id, so one browser votes once. */
const VOTER_COOKIE = "aura_voter";

async function voterId() {
  const id = (await cookies()).get(VOTER_COOKIE)?.value;
  return id && UUID_RE.test(id) ? id : null;
}

/** Public: this visitor's vote in the running poll, and the results once they have voted. */
export async function GET() {
  const voter = await voterId();
  const poll = voter && (await getActivePoll());
  const choice = poll ? await getChoice(poll.id, voter) : null;
  const state: PollState = { pollId: poll ? poll.id : null, choice, counts: poll && choice != null ? await countVotes(poll) : null };
  return Response.json(state, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const poll = await getActivePoll();
  if (!poll || poll.id !== b?.pollId) {
    return Response.json({ error: "This poll has ended. Reload the page to see the new one." }, { status: 409 });
  }
  if (!Number.isInteger(b.choice) || b.choice < 0 || b.choice >= poll.options.length) return badRequest("Choose an option.");

  const known = await voterId();
  const voter = known ?? crypto.randomUUID();
  if (!known || (await getChoice(poll.id, voter)) == null) {
    const hash = ipHash(request);
    if (await overLimit("site_poll_votes", hash)) return tooMany();
    await insertVote(poll.id, voter, b.choice, hash);
  }
  (await cookies()).set(VOTER_COOKIE, voter, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/poll",
    maxAge: 365 * 24 * 60 * 60,
  });
  const state: PollState = { pollId: poll.id, choice: await getChoice(poll.id, voter), counts: await countVotes(poll) };
  return Response.json(state);
}
