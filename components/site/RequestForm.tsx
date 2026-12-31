"use client";

import { useState } from "react";
import { ctaClass } from "@/components/site/Heading";
import { Field, FormError, Honeypot } from "@/components/site/fields";
import { useOffer } from "@/components/site/WhileOffer";
import {
  BUDGETS,
  FAST_DELIVERY,
  OCCASIONS,
  OFFER,
  PHOTO_TIP,
  STYLES,
  WHATSAPP_NUMBER,
  normalizePhone,
  offerOn,
  requestMessage,
  requestRef,
  whatsappUrl,
  type RequestInput,
} from "@/lib/engagement";
import { postJson } from "@/lib/postJson";
import { cleanCode, readRef } from "@/lib/referral";

/** Whose link brought this visitor: the one in the address, or the last one they opened. */
function currentRef() {
  const here = cleanCode(new URLSearchParams(window.location.search).get("ref"));
  if (here) return here;
  try {
    return readRef(window.localStorage);
  } catch {
    return null; // storage is blocked
  }
}

/**
 * Custom wallpaper request. It is saved first, then WhatsApp opens in this tab (browsers block a
 * new window after a network request). The link stays for when it didn't open.
 */
export default function RequestForm({ offer: rendered }: { offer: boolean }) {
  const offer = useOffer(rendered);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const [sent, setSent] = useState<{ id: string; url: string } | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = Object.fromEntries(new FormData(e.currentTarget)) as unknown as RequestInput;
    if (!normalizePhone(input.whatsapp)) {
      return setState({ error: "Check your WhatsApp number. Outside India, start with + and the country code." });
    }
    setState({ busy: true });
    try {
      const { id, ref } = await postJson<{ id: string; ref?: string | null }>("/api/custom-request", { ...input, ref: currentRef() });
      const url = whatsappUrl(WHATSAPP_NUMBER, requestMessage(id, input, offerOn(), ref));
      setSent({ id, url });
      window.location.assign(url);
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Something went wrong." });
    }
  };

  if (sent) {
    return (
      <div role="status" className="border-l-4 border-rust py-2 pl-5">
        <p className="font-serif text-fluid-h3 font-bold text-ink">
          Your idea is with us.
        </p>
        <p className="mt-2 max-w-[52ch] text-fluid-base leading-relaxed text-body">
          Your reference is <strong className="text-ink">{requestRef(sent.id)}</strong>. Send us the
          message on WhatsApp, so we can reply with your price. You can add your photos in the same chat. {PHOTO_TIP}
        </p>
        <a
          href={sent.url}
          target="_blank"
          rel="noopener"
          className={`${ctaClass} mt-5`}
        >
          Open WhatsApp again
        </a>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="relative grid gap-5">
      <Honeypot />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name">
          <input name="name" required maxLength={60} autoComplete="name" className="paper-input" />
        </Field>
        <Field label="WhatsApp number" hint="Outside India, start with + and the country code.">
          <input name="whatsapp" type="tel" required maxLength={30} autoComplete="tel" className="paper-input" />
        </Field>
        <Field label="Phone model" hint="Android only. 3D wallpapers don't work on iPhone.">
          <input name="phoneModel" required maxLength={60} placeholder="Samsung Galaxy S24" className="paper-input" />
        </Field>
        <SelectField label="Occasion" name="occasion" options={OCCASIONS} />
        <SelectField label="Style" name="style" options={STYLES} />
        <SelectField label="Budget" name="budget" options={offer ? OFFER.budgets : BUDGETS} />
      </div>
      <Field
        label="Your idea"
        hint={`You can add photos on WhatsApp after this, but only ones you may use. ${PHOTO_TIP} We can't make movie or anime characters, celebrities or brand logos.`}
      >
        <textarea
          name="idea"
          required
          minLength={10}
          maxLength={1000}
          rows={5}
          placeholder="Our dog Bruno sitting in a field of sunflowers at sunset"
          className="paper-input"
        />
      </Field>
      {state.error && <FormError>{state.error}</FormError>}
      <div>
        <button disabled={state.busy} className={ctaClass}>
          {state.busy ? "Saving..." : "Continue on WhatsApp"}
        </button>
        <p className="mt-3 max-w-[60ch] text-fluid-sm text-soft">
          You&apos;ll know the exact price {!FAST_DELIVERY && "and the delivery date "}before you pay. We use your number only to talk about this request.
        </p>
      </div>
    </form>
  );
}

function SelectField({ label, name, options }: { label: string; name: string; options: string[] }) {
  return (
    <Field label={label}>
      <select name={name} className="paper-input">
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </Field>
  );
}
