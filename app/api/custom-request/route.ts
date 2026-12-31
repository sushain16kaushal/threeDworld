import { BUDGETS, OCCASIONS, OFFER, STYLES, normalizePhone } from "@/lib/engagement";
import { cleanCode } from "@/lib/referral";
import { findReferrer, insertRequest, ipHash, overLimit, tooMany } from "@/lib/server/engagement";
import { badRequest, str } from "@/lib/server/validate";

/** Public: a custom wallpaper request. Saved here first, so it isn't lost if the WhatsApp message is never sent. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return badRequest("Invalid request.");
  if (b.hp) return Response.json({ id: crypto.randomUUID() }); // a hidden field only bots fill in

  const name = str(b.name, 60);
  if (!name) return badRequest("Enter your name.");
  const whatsapp = normalizePhone(str(b.whatsapp, 30));
  if (!whatsapp) return badRequest("Check your WhatsApp number. Outside India, start with + and the country code.");
  const phoneModel = str(b.phoneModel, 60);
  if (!phoneModel) return badRequest("Enter your phone model.");
  const idea = str(b.idea, 1000);
  if (idea.length < 10) return badRequest("Tell us a little more about your idea.");
  // Both price lists: the offer may start or end while the form is open.
  const budgets = [...BUDGETS, ...OFFER.budgets];
  if (!OCCASIONS.includes(b.occasion) || !STYLES.includes(b.style) || !budgets.includes(b.budget)) {
    return badRequest("Choose the occasion, style and budget.");
  }

  const hash = ipHash(request);
  if (await overLimit("custom_requests", hash)) return tooMany();
  const referrer = await findReferrer(cleanCode(b.ref));
  const id = await insertRequest(
    { name, whatsapp, phoneModel, idea, occasion: b.occasion, style: b.style, budget: b.budget },
    hash,
    referrer?.id ?? null,
  );
  return Response.json({ id, ref: referrer?.code ?? null });
}
