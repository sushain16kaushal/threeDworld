import { insertFeedback, ipHash, overLimit, tooMany } from "@/lib/server/engagement";
import { badRequest, str } from "@/lib/server/validate";

/** Public: the website's feedback form. */
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") return badRequest("Invalid request.");
  if (b.hp) return Response.json({ ok: true }); // a hidden field only bots fill in

  if (!Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5) return badRequest("Choose a rating.");
  const message = str(b.message, 1000);
  if (message.length < 3) return badRequest("Write a few words about your experience.");

  const hash = ipHash(request);
  if (await overLimit("site_feedback", hash)) return tooMany();
  await insertFeedback(
    {
      rating: b.rating,
      message,
      name: str(b.name, 60) || null,
      phoneModel: str(b.phoneModel, 60) || null,
      consent: b.consent === true,
    },
    hash,
  );
  return Response.json({ ok: true });
}
