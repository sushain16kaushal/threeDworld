"use client";

import { useEffect, useState } from "react";
import { SectionTitle, ctaClass } from "@/components/site/Heading";
import { FormError } from "@/components/site/fields";
import type { PollState, PublicPoll } from "@/lib/engagement";
import { postJson } from "@/lib/postJson";

/** The running poll. Results show once this browser has voted (one vote each). */
export default function Poll({ poll }: { poll: PublicPoll }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<PollState | null>(null);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});

  useEffect(() => {
    let current = true;
    fetch("/api/poll", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      // The page is cached: right after a poll is replaced, the answer may be about the new one.
      .then((s: PollState | null) => current && s?.pollId === poll.id && s.counts && setResult(s))
      .catch(() => {}); // not known: they can still vote, and a second vote doesn't count
    return () => {
      current = false;
    };
  }, [poll]);

  const vote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (picked == null) return setState({ error: "Choose an option." });
    setState({ busy: true });
    try {
      setResult(await postJson<PollState>("/api/poll", { pollId: poll.id, choice: picked }));
      setState({});
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Something went wrong." });
    }
  };

  const counts = result?.counts;
  const total = counts?.reduce((a, b) => a + b, 0) ?? 0;

  return (
    <div className="grid gap-x-[clamp(2rem,4vw,5rem)] gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div>
        <SectionTitle>{poll.question}</SectionTitle>
        <p className="mt-4 max-w-[42ch] text-fluid-lg leading-relaxed text-body">
          {counts
            ? `Thanks for voting. ${total} ${total === 1 ? "vote" : "votes"} so far.`
            : "Your vote helps us decide what to make next."}
        </p>
        {counts && (
          <p className="mt-3 max-w-[42ch] text-fluid-base leading-relaxed text-body">
            Have something of your own in mind?{" "}
            <a href="/custom" className="font-semibold text-rust underline underline-offset-4 hover:text-rust-dark">
              Ask for a custom wallpaper
            </a>
          </p>
        )}
      </div>
      {counts ? (
        <ul role="status" className="grid gap-3">
          {poll.options.map((option, i) => {
            const percent = total ? Math.round((counts[i] / total) * 100) : 0;
            return (
              <li key={option} className="relative overflow-hidden rounded-[3px] border border-ink/25 px-4 py-3">
                <span aria-hidden className="absolute inset-y-0 left-0 bg-rust/20" style={{ width: `${percent}%` }} />
                <span className="relative flex justify-between gap-4 text-fluid-base font-semibold text-ink">
                  <span>
                    {option}
                    {result.choice === i && <span className="font-normal text-body"> (your vote)</span>}
                  </span>
                  <span>{percent}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <form onSubmit={vote} className="grid gap-5">
          <fieldset>
            <legend className="sr-only">{poll.question}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {poll.options.map((option, i) => (
                <label
                  key={option}
                  className="flex min-h-13 cursor-pointer items-center gap-3 rounded-[3px] border border-ink/30 px-4 py-2 text-fluid-base font-semibold text-ink hover:border-rust has-checked:border-rust has-checked:bg-rust/10 has-focus-visible:outline-2 has-focus-visible:outline-ink"
                >
                  <input
                    type="radio"
                    name="choice"
                    checked={picked === i}
                    onChange={() => setPicked(i)}
                    className="size-5 shrink-0 accent-rust"
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>
          {state.error && <FormError>{state.error}</FormError>}
          <button disabled={state.busy} className={`${ctaClass} justify-self-start`}>
            {state.busy ? "Voting..." : "Vote"}
          </button>
        </form>
      )}
    </div>
  );
}
