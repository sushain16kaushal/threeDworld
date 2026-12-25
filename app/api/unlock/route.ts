import { toPack } from "@/lib/server/app-api";
import { ipHash } from "@/lib/server/engagement";
import { recordFailure, redeem, tooManyFailures } from "@/lib/server/unlock";
import { str } from "@/lib/server/validate";
import { normalizeCode } from "@/lib/unlock";

/**
 * Public: the Android app turns an unlock code into its private wallpaper. The contract is in
 * section 12 of ANDROID_HANDOFF.md: the app acts on "reason", "error" is text it may show.
 */
const FAILED = {
  bad_request: [400, "Something went wrong. Update the app and try again."],
  invalid_code: [404, "This code isn't right. Check it and try again."],
  revoked: [410, "This code is no longer active. Message us on WhatsApp."],
  device_limit: [403, "This code is already used on the most phones it allows. Message us on WhatsApp."],
  rate_limited: [429, "Too many wrong codes. Please try again in an hour."],
  unavailable: [500, "Could not check the code right now. Please try again."],
} as const;

const fail = (reason: keyof typeof FAILED) => {
  const [status, error] = FAILED[reason];
  return Response.json({ reason, error }, { status, headers: { "Cache-Control": "no-store" } });
};

export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const deviceId = str(b?.deviceId, 200);
  if (typeof b?.code !== "string" || deviceId.length < 8) return fail("bad_request");
  try {
    const hash = ipHash(request);
    if (await tooManyFailures(hash)) return fail("rate_limited");
    const code = normalizeCode(b.code.slice(0, 40));
    const result = code ? await redeem(code, deviceId) : { reason: "invalid_code" as const };
    if ("reason" in result) {
      if (result.reason === "invalid_code") await recordFailure(hash);
      return fail(result.reason);
    }
    return Response.json({ code, pack: toPack(result.wallpaper) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("unlock:", e);
    return fail("unavailable");
  }
}
