/** Feedback, custom wallpaper requests and the poll: what the browser and the server share. */

/** Where custom requests continue on WhatsApp: country code + number, digits only. */
export const WHATSAPP_NUMBER = "919953162805";
export const STARTING_PRICE = "₹199";
/**
 * true = the site promises delivery within 24 hours of payment. That needs a released app that can
 * receive a private wallpaper (unlock code). false = the delivery date is agreed with each price.
 */
export const FAST_DELIVERY: boolean = true;

export const OCCASIONS = ["Just for me", "Couple", "Birthday", "Anniversary", "Family", "Pet", "Festival", "Other"];
export const STYLES = ["Not sure, suggest one", "Realistic", "Anime style", "Fantasy", "Cyberpunk", "Devotional", "Minimal"];
export const BUDGETS = ["₹199 to ₹399", "₹400 to ₹699", "₹700 or more", "Not sure yet"];

/** Half price on every custom wallpaper. It ends by itself after its last day, in Indian time. */
export const OFFER = {
  title: "New Year offer: 50% off",
  start: Date.parse("2026-12-25T00:00:00+05:30"),
  /** Extended by two weeks: it was to end on 1 January. */
  lastDay: "15 January",
  end: Date.parse("2027-01-16T00:00:00+05:30"),
  notice: "New Year offer extended: 50% off custom wallpapers till 15 January",
  price: "₹99",
  budgets: ["₹99 to ₹199", "₹200 to ₹349", "₹350 or more", "Not sure yet"],
};
export const offerOn = (at = Date.now()) => at >= OFFER.start && at < OFFER.end;

export type RequestInput = {
  name: string;
  whatsapp: string;
  phoneModel: string;
  occasion: string;
  style: string;
  budget: string;
  idea: string;
};

export const STATUSES = {
  new: "New",
  quoted: "Quoted",
  paid: "Paid",
  in_progress: "In progress",
  delivered: "Delivered",
  cancelled: "Cancelled",
} as const;
export type RequestStatus = keyof typeof STATUSES;

export type CustomRequest = RequestInput & {
  id: string;
  status: RequestStatus;
  note: string;
  createdAt: string;
  /** The team member whose link it came from. Null: nobody. Missing until migration 0008 has run. */
  referrerId?: string | null;
};

/** Someone who brings customers with their own link. `paid`: their requests that were paid and not cancelled. */
export type TeamMember = { id: string; name: string; code: string; active: boolean; requests: number; paid: number };

export type Feedback = {
  id: string;
  rating: number;
  message: string;
  name: string | null;
  phoneModel: string | null;
  consent: boolean;
  approved: boolean;
  createdAt: string;
};

export type PublicPoll = { id: string; question: string; options: string[] };
export type AdminPoll = PublicPoll & { active: boolean; counts: number[]; createdAt: string };
/** This visitor's vote in the running poll. choice and counts are null until they have voted. */
export type PollState = { pollId: string | null; choice: number | null; counts: number[] | null };

/**
 * A WhatsApp number as wa.me wants it: digits with the country code. A plain 10-digit number is
 * taken as Indian; any other country needs a + or 00 in front. Null if it can't be a number.
 */
export function normalizePhone(input: string): string | null {
  const s = input.trim();
  if (!/^[+\d\s().-]+$/.test(s)) return null;
  const international = s.startsWith("+") || s.startsWith("00");
  const digits = s.replace(/\D/g, "").replace(/^00/, "");
  if (!international) {
    const local = digits.replace(/^0/, "");
    if (/^[6-9]\d{9}$/.test(local)) return `91${local}`;
    return /^91[6-9]\d{9}$/.test(digits) ? digits : null;
  }
  if (digits.startsWith("91")) return /^91[6-9]\d{9}$/.test(digits) ? digits : null;
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** WhatsApp shrinks normal photos; a document arrives as it is. */
export const PHOTO_TIP = "Send photos as a Document for the best quality.";

export const whatsappUrl = (number: string, text: string) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

/** Short reference both sides can quote in the chat. */
export const requestRef = (id: string) => id.slice(0, 8).toUpperCase();

/** `offer`: the request was sent while the offer was on. `ref`: the code of the team member whose link it came from. */
export function requestMessage(id: string, r: RequestInput, offer: boolean, ref: string | null = null) {
  return [
    "Hi Auradepth, I'd like a custom 3D wallpaper.",
    `Request: ${requestRef(id)}`,
    ...(ref ? [`Referred by: ${ref}`] : []),
    `Name: ${r.name}`,
    `Phone: ${r.phoneModel}`,
    `Occasion: ${r.occasion}`,
    `Style: ${r.style}`,
    `Budget: ${r.budget}`,
    ...(offer ? [OFFER.title] : []),
    `Idea: ${r.idea}`,
  ].join("\n");
}

/** What logged-in users of the Android app sent, from the app's own tables. */
export type AppActivity = {
  feedback: { id: string; rating: number | null; message: string | null; wallpaper: string | null; createdAt: string }[];
  polls: { id: string; question: string; active: boolean; options: string[]; counts: number[]; createdAt: string }[];
};
