"use client";

import { useCallback, useEffect, useState } from "react";
import { SmallButton } from "./AdminDashboard";
import { api } from "@/lib/admin";
import {
  OFFER,
  PHOTO_TIP,
  STATUSES,
  offerOn,
  requestRef,
  whatsappUrl,
  type AdminPoll,
  type AppActivity,
  type CustomRequest,
  type Feedback,
  type RequestStatus,
  type TeamMember,
} from "@/lib/engagement";
import { REF_DAYS } from "@/lib/referral";
import { slugify } from "@/lib/site";

/** The dashboard's tabs for what visitors send: custom requests, feedback and poll votes. */

/** A list from the admin API; every change answers with the new list. */
function useList<T>(path: string) {
  const [list, setList] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<T[]>(path).then(setList, (e) => setError(e.message));
  }, [path]);
  const run = useCallback(
    async (method: string, id: string | null, body?: object) => {
      setBusy(true);
      setError(null);
      try {
        setList(await api<T[]>(id ? `${path}/${id}` : path, method, body));
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [path],
  );
  return { list, error, busy, run };
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Heading({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <p className="mt-1 max-w-[65ch] text-copy-muted">{children}</p>
    </>
  );
}

function ListState({ list, error, empty }: { list: unknown[] | null; error: string | null; empty: string }) {
  if (error) return <p className="mt-4 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{error}</p>;
  if (!list) return <p className="mt-6 text-copy">Loading...</p>;
  return list.length ? null : <p className="mt-6 text-copy">{empty}</p>;
}

/** A titled part of a tab: what came from the website, or from the app. */
function Source({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function useAppActivity() {
  const [data, setData] = useState<AppActivity | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<AppActivity>("/api/admin/app-activity").then(setData, () => setError("Could not load the app's data."));
  }, []);
  return { data, error };
}

function Stars({ rating }: { rating: number }) {
  return (
    <p aria-label={`${rating} out of 5`} className="text-aura-cyan">
      {"★".repeat(rating)}
      <span className="text-white/25">{"★".repeat(5 - rating)}</span>
    </p>
  );
}

function PollResult({ options, counts }: { options: string[]; counts: number[] }) {
  const total = counts.reduce((a, b) => a + b, 0);
  return (
    <ul className="mt-3 grid max-w-2xl gap-2">
      {options.map((o, i) => (
        <li key={i} className="relative overflow-hidden rounded-lg px-3 py-2 text-sm text-copy ring-1 ring-white/10">
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 bg-aura-blue/35"
            style={{ width: `${total ? (counts[i] / total) * 100 : 0}%` }}
          />
          <span className="relative flex justify-between gap-3">
            <span>{o}</span>
            <span>{counts[i]}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function PollTitle({ poll }: { poll: Pick<AdminPoll, "question" | "active" | "counts" | "createdAt"> }) {
  const total = poll.counts.reduce((a, b) => a + b, 0);
  return (
    <div>
      <p className="font-semibold text-white">
        {poll.question}
        {poll.active && <span className="ml-2 rounded-full bg-aura px-2 py-0.5 text-xs font-semibold">Running</span>}
      </p>
      <p className="mt-0.5 text-sm text-copy-muted">
        {total} {total === 1 ? "vote" : "votes"} · {when(poll.createdAt)}
      </p>
    </div>
  );
}

const card = "rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10";

// ---------- Custom requests ----------

export function Requests() {
  const { list, error, busy, run } = useList<CustomRequest>("/api/admin/requests");
  const team = useList<TeamMember>("/api/admin/team");
  const [filter, setFilter] = useState<RequestStatus | "all">("all");
  const [from, setFrom] = useState("all"); // a member's id, or "direct"
  const theirs = list?.filter((r) => from === "all" || (r.referrerId ?? "direct") === from) ?? null;
  const count = (s: RequestStatus) => theirs?.filter((r) => r.status === s).length ?? 0;
  const shown = theirs?.filter((r) => filter === "all" || r.status === filter) ?? null;

  return (
    <section>
      <Heading title="Custom requests">
        Wallpapers people asked for. A request is here even if its sender never sent the WhatsApp message.
      </Heading>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex items-center gap-3 text-sm text-copy">
          Show
          <select className="input max-w-56 bg-ink-900" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="all">All ({theirs?.length ?? 0})</option>
            {Object.entries(STATUSES).map(([id, label]) => (
              <option key={id} value={id}>
                {label} ({count(id as RequestStatus)})
              </option>
            ))}
          </select>
        </label>
        {!!team.list?.length && (
          <label className="flex items-center gap-3 text-sm text-copy">
            Referred by
            <select className="input max-w-56 bg-ink-900" value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="all">Anyone</option>
              <option value="direct">Direct (nobody)</option>
              {team.list.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.code})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ListState list={shown} error={error} empty="No requests here yet." />
      <ul className="mt-6 grid gap-3">
        {shown?.map((r) => (
          <li key={r.id} className={card}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-white">{r.name}</p>
                <p className="mt-0.5 text-sm text-copy-muted">
                  <span className="font-mono">{requestRef(r.id)}</span> · {when(r.createdAt)} · +{r.whatsapp}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <select
                  aria-label={`Status of ${r.name}'s request`}
                  className="input w-auto bg-ink-900"
                  value={r.status}
                  disabled={busy}
                  onChange={(e) => run("PATCH", r.id, { status: e.target.value })}
                >
                  {Object.entries(STATUSES).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
                <a
                  href={whatsappUrl(r.whatsapp, `Hi ${r.name}, this is Auradepth about your custom wallpaper request ${requestRef(r.id)}. If you have photos for it, share them here. ${PHOTO_TIP}`)}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex min-h-10 items-center rounded-full bg-aura px-4 font-semibold text-white"
                >
                  WhatsApp
                </a>
                <SmallButton
                  danger
                  disabled={busy}
                  onClick={() => window.confirm(`Delete ${r.name}'s request? This can't be undone.`) && run("DELETE", r.id)}
                >
                  Delete
                </SmallButton>
              </div>
            </div>
            <p className="mt-3 max-w-[65ch] break-words whitespace-pre-wrap text-copy">{r.idea}</p>
            <p className="mt-2 text-sm text-copy-muted">{[r.phoneModel, r.occasion, r.style, r.budget].join(" · ")}</p>
            {offerOn(Date.parse(r.createdAt)) && <p className="mt-2 text-sm font-semibold text-white">{OFFER.title}</p>}
            {!!team.list?.length && (
              <label className="mt-3 flex items-center gap-3 text-sm text-copy">
                Referred by
                <select
                  className={`input max-w-56 bg-ink-900 ${r.referrerId ? "font-semibold text-white" : ""}`}
                  value={r.referrerId ?? ""}
                  disabled={busy}
                  onChange={(e) => run("PATCH", r.id, { referrerId: e.target.value || null })}
                >
                  <option value="">Direct</option>
                  {team.list.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <NoteField key={r.note} value={r.note} onSave={(note) => run("PATCH", r.id, { note })} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Saves when you leave the field. */
function NoteField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      aria-label="Private note"
      className="input mt-3"
      maxLength={1000}
      placeholder="Private note: price, deadline, payment"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft.trim() !== value && onSave(draft.trim())}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

// ---------- Team ----------

/** The live site's address, also in a dashboard on localhost if NEXT_PUBLIC_SITE_URL is set. */
const refLink = (code: string) => `${process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "") || window.location.origin}/custom?ref=${code}`;

export function Team() {
  const { list, error, busy, run } = useList<TeamMember>("/api/admin/team");
  const [name, setName] = useState("");
  const [typed, setTyped] = useState<string | null>(null); // null: made from the name
  const [copied, setCopied] = useState<string | null>(null);
  const code = typed ?? slugify(name).slice(0, 30).replace(/-+$/, "");

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run("POST", null, { name, code })) {
      setName("");
      setTyped(null);
    }
  };
  const copy = async (m: TeamMember) => {
    try {
      await navigator.clipboard.writeText(refLink(m.code));
      setCopied(m.id);
    } catch {
      window.prompt("Copy this link:", refLink(m.code));
    }
  };

  return (
    <section>
      <Heading title="Team">
        Everyone gets their own link to post. A custom request sent within {REF_DAYS} days of opening it shows their name.
        If someone opened two links, the last one counts.
      </Heading>
      <ListState list={list} error={error} empty="Nobody here yet. Add someone below." />
      <ul className="mt-6 grid gap-3">
        {list?.map((m) => (
          <li key={m.id} className={`${card} flex flex-wrap items-start justify-between gap-3`}>
            <div className="min-w-0">
              <p className="font-semibold text-white">
                {m.name}
                {!m.active && <span className="ml-2 text-sm font-normal text-copy-muted">Paused: new requests don&apos;t count</span>}
              </p>
              <p className="mt-0.5 font-mono text-sm break-all text-copy">{refLink(m.code)}</p>
              <p className="mt-2 text-sm text-copy">
                {m.requests} {m.requests === 1 ? "request" : "requests"} · <strong className="text-white">{m.paid} paid</strong>
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <SmallButton onClick={() => copy(m)}>{copied === m.id ? "Copied" : "Copy link"}</SmallButton>
              <SmallButton disabled={busy} onClick={() => run("PATCH", m.id, { active: !m.active })}>
                {m.active ? "Pause" : "Turn on"}
              </SmallButton>
              {m.requests === 0 && (
                <SmallButton
                  danger
                  disabled={busy}
                  onClick={() => window.confirm(`Delete ${m.name} and their link?`) && run("DELETE", m.id)}
                >
                  Delete
                </SmallButton>
              )}
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={add} className="glass mt-8 grid max-w-2xl gap-5 rounded-3xl p-6">
        <h2 className="font-display text-lg font-semibold">Add someone</h2>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">Name</span>
          <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">Link name (can&apos;t be changed later)</span>
          <input className="input" required maxLength={30} placeholder="rahul" value={code} onChange={(e) => setTyped(e.target.value.toLowerCase())} />
          {code && <span className="mt-1.5 block text-sm break-all text-copy-muted">{refLink(code)}</span>}
        </label>
        <button disabled={busy} className="min-h-12 rounded-full bg-aura font-semibold text-white disabled:opacity-60">
          {busy ? "Saving..." : "Add and make the link"}
        </button>
      </form>
    </section>
  );
}

// ---------- Feedback ----------

export function FeedbackList() {
  const { list, error, busy, run } = useList<Feedback>("/api/admin/feedback");
  const app = useAppActivity();
  const average = list?.length ? (list.reduce((a, f) => a + f.rating, 0) / list.length).toFixed(1) : null;

  return (
    <section>
      <Heading title="Feedback">What visitors of the website and users of the Android app sent.</Heading>
      <Source title="Website">
        <p className="mt-1 max-w-[65ch] text-sm text-copy-muted">
          {average && `Average ${average} out of 5 from ${list!.length}. `}
          Tick &quot;On website&quot; to show one as a review (the newest 6 are shown). Only possible if its sender allowed it.
        </p>
        <ListState list={list} error={error} empty="No feedback yet." />
        <ul className="mt-6 grid gap-3">
          {list?.map((f) => (
            <li key={f.id} className={`${card} flex flex-wrap items-start justify-between gap-4`}>
              <div className="min-w-0 flex-1 basis-72">
                <Stars rating={f.rating} />
                <p className="mt-1 max-w-[65ch] break-words whitespace-pre-wrap text-copy">{f.message}</p>
                <p className="mt-2 text-sm text-copy-muted">
                  {[f.name ?? "No name", f.phoneModel, when(f.createdAt)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm">
                {f.consent ? (
                  <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 ring-1 ring-white/15">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-aura-cyan"
                      checked={f.approved}
                      disabled={busy}
                      onChange={(e) => run("PATCH", f.id, { approved: e.target.checked })}
                    />
                    On website
                  </label>
                ) : (
                  <span className="text-copy-muted">Private</span>
                )}
                <SmallButton
                  danger
                  disabled={busy}
                  onClick={() => window.confirm("Delete this feedback? This can't be undone.") && run("DELETE", f.id)}
                >
                  Delete
                </SmallButton>
              </div>
            </li>
          ))}
        </ul>
      </Source>
      <Source title="Android app">
        <ListState list={app.data?.feedback ?? null} error={app.error} empty="No feedback from the app yet." />
        <ul className="mt-4 grid gap-3">
          {app.data?.feedback.map((f) => (
            <li key={f.id} className={card}>
              {f.rating != null && <Stars rating={f.rating} />}
              {f.message && <p className="mt-1 max-w-[65ch] break-words whitespace-pre-wrap text-copy">{f.message}</p>}
              <p className="mt-2 text-sm text-copy-muted">{[f.wallpaper, when(f.createdAt)].filter(Boolean).join(" · ")}</p>
            </li>
          ))}
        </ul>
      </Source>
    </section>
  );
}

// ---------- Poll ----------

const SUGGESTED = {
  question: "Which wallpapers should we make next?",
  options: ["Devotional", "Cars & Bikes", "Love & Couples", "Indian Festivals", "Mountains", "Gaming"],
};

export function Polls() {
  const { list, error, busy, run } = useList<AdminPoll>("/api/admin/polls");
  const app = useAppActivity();
  const [question, setQuestion] = useState(SUGGESTED.question);
  const [options, setOptions] = useState(SUGGESTED.options.join("\n"));

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (list?.some((p) => p.active) && !window.confirm("This closes the running poll. Its votes are kept. Start the new one?")) return;
    await run("POST", null, { question, options: options.split("\n").map((o) => o.trim()).filter(Boolean) });
  };

  return (
    <section>
      <Heading title="Poll">The website and the Android app each have their own poll.</Heading>
      <Source title="Website">
        <p className="mt-1 max-w-[65ch] text-sm text-copy-muted">One runs at a time. Visitors see the results after they vote.</p>
        <ListState list={list} error={error} empty="No poll yet. Start one below." />
        <ul className="mt-6 grid gap-3">
          {list?.map((p) => (
              <li key={p.id} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <PollTitle poll={p} />
                  <div className="flex gap-2 text-sm">
                    <SmallButton disabled={busy} onClick={() => run("PATCH", p.id, { active: !p.active })}>
                      {p.active ? "Close" : "Run again"}
                    </SmallButton>
                    <SmallButton
                      danger
                      disabled={busy}
                      onClick={() => window.confirm("Delete this poll and its votes? This can't be undone.") && run("DELETE", p.id)}
                    >
                      Delete
                    </SmallButton>
                  </div>
                </div>
                <PollResult options={p.options} counts={p.counts} />
              </li>
          ))}
        </ul>

        <form onSubmit={start} className="glass mt-8 grid max-w-2xl gap-5 rounded-3xl p-6">
          <h2 className="font-display text-lg font-semibold">New poll</h2>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-copy">Question</span>
            <input className="input" required maxLength={120} value={question} onChange={(e) => setQuestion(e.target.value)} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-copy">Options, one per line (2 to 8)</span>
            <textarea className="input" required rows={7} value={options} onChange={(e) => setOptions(e.target.value)} />
          </label>
          <button disabled={busy} className="min-h-12 rounded-full bg-aura font-semibold text-white disabled:opacity-60">
            {busy ? "Saving..." : "Start this poll"}
          </button>
        </form>
      </Source>
      <Source title="Android app">
        <p className="mt-1 max-w-[65ch] text-sm text-copy-muted">Results only: this poll is managed on the app&apos;s side.</p>
        <ListState list={app.data?.polls ?? null} error={app.error} empty="No poll in the app yet." />
        <ul className="mt-4 grid gap-3">
          {app.data?.polls.map((p) => (
            <li key={p.id} className={card}>
              <PollTitle poll={p} />
              <PollResult options={p.options} counts={p.counts} />
            </li>
          ))}
        </ul>
      </Source>
    </section>
  );
}
