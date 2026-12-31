import "server-only";
import { createHmac } from "node:crypto";
import { cacheLife, cacheTag } from "next/cache";
import { SITE_TAG } from "@/lib/server/data";
import { sql } from "@/lib/server/db";
import type { AdminPoll, AppActivity, CustomRequest, Feedback, PublicPoll, RequestInput, RequestStatus, TeamMember } from "@/lib/engagement";
import type { Review } from "@/lib/reviews";

/** Tables of migration 0005 (not the Android app's own polls and poll_votes). The public page works without them (no poll, no reviews). */

export const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Who sent it, for the spam limit only: a keyed hash, so the IP itself is never stored. */
export function ipHash(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  return createHmac("sha256", process.env.JWT_SECRET ?? "").update(ip).digest("hex").slice(0, 32);
}

/** Many phones can share one mobile network IP, so the limits are not tight. */
const HOURLY_LIMIT = { site_feedback: 10, custom_requests: 10, site_poll_votes: 100 };

export async function overLimit(table: keyof typeof HOURLY_LIMIT, hash: string) {
  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from ${sql(table)}
    where ip_hash = ${hash} and created_at > now() - interval '1 hour'`;
  return n >= HOURLY_LIMIT[table];
}

export const tooMany = () =>
  Response.json({ error: "Too many messages from your network. Please try again in an hour." }, { status: 429 });

// ---------- Public page ----------

/**
 * The running poll and the approved reviews. An admin change expires this at once. It also
 * refreshes every 5 minutes, because a page being rendered at the very moment of a change can
 * put the old answer back into the cache.
 */
export async function getPublicExtras(): Promise<{ poll: PublicPoll | null; reviews: Review[] }> {
  "use cache";
  cacheTag(SITE_TAG);
  try {
    const [poll] = await sql<PublicPoll[]>`select id, question, options from site_polls where active`;
    const rows = await sql<{ name: string | null; quote: string; rating: Review["rating"] }[]>`
      select name, message as quote, rating from site_feedback
      where approved and consent order by created_at desc limit 6`;
    cacheLife({ stale: 300, revalidate: 300, expire: 30 * 24 * 60 * 60 });
    return {
      poll: poll ? { id: poll.id, question: poll.question, options: poll.options } : null,
      reviews: rows.map((r) => ({ name: r.name || "Auradepth user", quote: r.quote, rating: r.rating })),
    };
  } catch (e) {
    console.error("getPublicExtras:", e);
    cacheLife("minutes");
    return { poll: null, reviews: [] };
  }
}

// ---------- Feedback ----------

export type NewFeedback = Pick<Feedback, "rating" | "message" | "name" | "phoneModel" | "consent">;

export async function insertFeedback(f: NewFeedback, hash: string) {
  await sql`insert into site_feedback ${sql({ ...f, ipHash: hash })}`;
}

export async function listFeedback() {
  return sql<Feedback[]>`
    select id, rating, message, name, phone_model, consent, approved, created_at
    from site_feedback order by created_at desc limit 500`;
}

/** False if there is no such feedback, or its sender didn't allow showing it. */
export async function setFeedbackApproved(id: string, approved: boolean) {
  const rows = await sql`
    update site_feedback set approved = ${approved} where id = ${id} and (consent or not ${approved}::boolean) returning id`;
  return rows.length > 0;
}

export async function deleteFeedback(id: string) {
  await sql`delete from site_feedback where id = ${id}`;
}

// ---------- Custom wallpaper requests ----------

export async function insertRequest(r: RequestInput, hash: string, referrerId: string | null) {
  // (the column is only named when needed: requests must be saved before migration 0008 too)
  const values = { ...r, ipHash: hash, ...(referrerId && { referrerId }) };
  const [row] = await sql<{ id: string }[]>`insert into custom_requests ${sql(values)} returning id`;
  return row.id;
}

export async function listRequests(): Promise<CustomRequest[]> {
  // select *: works before migration 0008 has added its column.
  const rows = await sql<(CustomRequest & { ipHash?: string })[]>`
    select * from custom_requests order by created_at desc limit 500`;
  return rows.map((r) => ({ ...r, ipHash: undefined }));
}

export async function updateRequest(id: string, patch: { status?: RequestStatus; note?: string; referrerId?: string | null }) {
  if (!Object.keys(patch).length) return;
  await sql`update custom_requests set ${sql(patch)} where id = ${id}`;
}

export async function deleteRequest(id: string) {
  await sql`delete from custom_requests where id = ${id}`;
}

// ---------- Team members and their links (table of migration 0008) ----------

/** The active member with this code. Never stops a request: without the table, or on an error, it's nobody. */
export async function findReferrer(code: string | null) {
  if (!code) return null;
  try {
    const [row] = await sql<{ id: string; code: string }[]>`select id, code from team_members where code = ${code} and active`;
    return row ?? null;
  } catch (e) {
    console.error("findReferrer:", e);
    return null;
  }
}

export async function memberExists(id: string) {
  return (await sql`select 1 from team_members where id = ${id}`).length > 0;
}

export async function listTeam() {
  return sql<TeamMember[]>`
    select m.id, m.name, m.code, m.active, count(r.id)::int as requests,
      (count(r.id) filter (where r.status in ('paid', 'in_progress', 'delivered')))::int as paid
    from team_members m left join custom_requests r on r.referrer_id = m.id
    group by m.id order by m.active desc, m.created_at`;
}

/** False if the code is taken. */
export async function insertMember(name: string, code: string) {
  const rows = await sql`insert into team_members ${sql({ name, code })} on conflict (code) do nothing returning id`;
  return rows.length > 0;
}

export async function setMemberActive(id: string, active: boolean) {
  await sql`update team_members set active = ${active} where id = ${id}`;
}

/** False if they have requests. */
export async function deleteMember(id: string) {
  await sql`delete from team_members m where id = ${id} and not exists (select 1 from custom_requests where referrer_id = m.id)`;
  return !(await memberExists(id));
}

// ---------- Poll ----------

export async function getActivePoll() {
  const [poll] = await sql<PublicPoll[]>`select id, question, options from site_polls where active`;
  return poll ?? null;
}

export async function getChoice(pollId: string, voterId: string) {
  const [row] = await sql<{ choice: number }[]>`
    select choice from site_poll_votes where poll_id = ${pollId} and voter_id = ${voterId}`;
  return row?.choice ?? null;
}

/** One vote per voter: a second one is ignored. */
export async function insertVote(pollId: string, voterId: string, choice: number, hash: string) {
  await sql`
    insert into site_poll_votes ${sql({ pollId, voterId, choice, ipHash: hash })} on conflict (poll_id, voter_id) do nothing`;
}

/** Votes per option, in the options' order. */
export async function countVotes(poll: PublicPoll) {
  const rows = await sql<{ choice: number; n: number }[]>`
    select choice, count(*)::int as n from site_poll_votes where poll_id = ${poll.id} group by choice`;
  return poll.options.map((_, i) => rows.find((r) => r.choice === i)?.n ?? 0);
}

export async function listPolls(): Promise<AdminPoll[]> {
  const polls = await sql<Omit<AdminPoll, "counts">[]>`
    select id, question, options, active, created_at from site_polls order by created_at desc limit 50`;
  return Promise.all(polls.map(async (p) => ({ ...p, counts: await countVotes(p) })));
}

/** Saves a poll and runs it in place of the current one. */
export async function insertPoll(question: string, options: string[]) {
  await sql.begin(async (tx) => {
    await tx`update site_polls set active = false where active`;
    await tx`insert into site_polls ${tx({ question, options: tx.json(options), active: true })}`;
  });
}

export async function setPollActive(id: string, active: boolean) {
  await sql.begin(async (tx) => {
    if (active) await tx`update site_polls set active = false where active and id <> ${id}`;
    await tx`update site_polls set active = ${active} where id = ${id}`;
  });
}

export async function deletePoll(id: string) {
  await sql`delete from site_polls where id = ${id}`;
}

// ---------- The Android app's own tables (made and owned by the app's side; only read here) ----------

export async function getAppActivity(): Promise<AppActivity> {
  const [feedback, polls, options] = await Promise.all([
    sql<AppActivity["feedback"]>`
      select f.id, f.rating, f.message, coalesce(w.title, f.wallpaper_id) as wallpaper, f.created_at
      from wallpaper_feedback f left join wallpapers w on w.id = f.wallpaper_id
      order by f.created_at desc limit 500`,
    sql<Omit<AppActivity["polls"][number], "options" | "counts">[]>`
      select id, title as question, is_active and (closes_at is null or closes_at > now()) as active, created_at
      from polls order by created_at desc limit 50`,
    sql<{ pollId: string; label: string; votes: number }[]>`
      select o.poll_id, o.label, count(v.option_id)::int as votes
      from poll_options o left join poll_votes v on v.option_id = o.id
      group by o.id, o.poll_id, o.label, o.sort_order order by o.sort_order, o.label`,
  ]);
  return {
    feedback,
    polls: polls.map((p) => {
      const own = options.filter((o) => o.pollId === p.id);
      return { ...p, options: own.map((o) => o.label), counts: own.map((o) => o.votes) };
    }),
  };
}
