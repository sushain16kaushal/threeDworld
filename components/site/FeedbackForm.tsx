"use client";

import { useState } from "react";
import { ctaClass } from "@/components/site/Heading";
import { Field, FormError, Honeypot } from "@/components/site/fields";
import { postJson } from "@/lib/postJson";

export default function FeedbackForm() {
  const [rating, setRating] = useState(0);
  const [state, setState] = useState<{ busy?: boolean; done?: boolean; error?: string }>({});

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!rating) return setState({ error: "Choose a rating." });
    setState({ busy: true });
    try {
      await postJson("/api/feedback", { ...Object.fromEntries(data), rating, consent: data.get("consent") === "on" });
      setState({ done: true });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Something went wrong." });
    }
  };

  if (state.done) {
    return (
      <p role="status" className="self-start border-l-4 border-rust py-2 pl-5 font-serif text-fluid-h3 font-bold text-ink">
        Thank you. Your feedback has reached us.
      </p>
    );
  }
  return (
    <form onSubmit={submit} className="relative grid gap-5">
      <Honeypot />
      <fieldset>
        <legend className="text-fluid-base font-semibold text-ink">Your rating</legend>
        <div className="mt-1 -ml-2 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className={`grid h-12 w-12 cursor-pointer place-items-center rounded-[3px] text-[2rem] leading-none has-focus-visible:outline-2 has-focus-visible:outline-ink ${
                n <= rating ? "text-rust" : "text-ink/35 hover:text-rust/60"
              }`}
            >
              <input
                type="radio"
                name="rating"
                value={n}
                checked={rating === n}
                onChange={() => setRating(n)}
                className="sr-only"
                aria-label={`${n} out of 5`}
              />
              <span aria-hidden>★</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Your message">
        <textarea name="message" required minLength={3} maxLength={1000} rows={4} className="paper-input" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name (optional)">
          <input name="name" maxLength={60} autoComplete="name" className="paper-input" />
        </Field>
        <Field label="Phone model (optional)">
          <input name="phoneModel" maxLength={60} placeholder="Redmi Note 13" className="paper-input" />
        </Field>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-fluid-base text-body">
        <input type="checkbox" name="consent" className="size-5 shrink-0 accent-rust" />
        You may show my message and name on this website.
      </label>
      {state.error && <FormError>{state.error}</FormError>}
      <button disabled={state.busy} className={`${ctaClass} justify-self-start`}>
        {state.busy ? "Sending..." : "Send feedback"}
      </button>
    </form>
  );
}
