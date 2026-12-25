import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUDGETS, OCCASIONS, OFFER, STYLES, normalizePhone, offerOn, requestMessage } from "@/lib/engagement";

const store = vi.hoisted(() => ({ requests: [] as unknown[], feedback: [] as unknown[], over: false }));
vi.mock("@/lib/server/engagement", () => ({
  ipHash: () => "hash",
  overLimit: async () => store.over,
  tooMany: () => Response.json({ error: "Too many" }, { status: 429 }),
  insertRequest: async (r: unknown) => (store.requests.push(r), "id-1"),
  insertFeedback: async (f: unknown) => void store.feedback.push(f),
}));

import { POST as postRequest } from "@/app/api/custom-request/route";
import { POST as postFeedback } from "@/app/api/feedback/route";

const post = (body: unknown) => new Request("https://auradepth.example/api", { method: "POST", body: JSON.stringify(body) });
const valid = {
  name: "Asha", whatsapp: "98765 43210", phoneModel: "Pixel 9", idea: "Our dog in a flower field",
  occasion: OCCASIONS[0], style: STYLES[0], budget: BUDGETS[0],
};

beforeEach(() => Object.assign(store, { requests: [], feedback: [], over: false }));

describe("normalizePhone", () => {
  it.each([
    ["98765 43210", "919876543210"],
    ["09876543210", "919876543210"],
    ["+91 98765-43210", "919876543210"],
    ["919876543210", "919876543210"],
    ["+1 (415) 555-0123", "14155550123"],
    ["0044 7700 900123", "447700900123"],
  ])("%s", (input, out) => expect(normalizePhone(input)).toBe(out));
  it.each(["", "12345", "1234567890", "+91 12345", "987654321o", "4155550123456"])("refuses %s", (s) =>
    expect(normalizePhone(s)).toBeNull());
});

describe("custom request", () => {
  it("is saved with a normalized number", async () => {
    expect((await postRequest(post(valid))).status).toBe(200);
    expect(store.requests).toEqual([{ ...valid, whatsapp: "919876543210" }]);
  });
  it.each([{ name: " " }, { whatsapp: "123" }, { phoneModel: "" }, { idea: "short" }, { budget: "free" }])(
    "refuses %o", async (bad) => {
      expect((await postRequest(post({ ...valid, ...bad }))).status).toBe(400);
      expect(store.requests).toEqual([]);
    });
  it("drops bots silently and limits floods", async () => {
    expect((await postRequest(post({ ...valid, hp: "x" }))).status).toBe(200);
    store.over = true;
    expect((await postRequest(post(valid))).status).toBe(429);
    expect(store.requests).toEqual([]);
  });
});

describe("New Year offer", () => {
  it.each([
    ["2026-12-24T23:59:59+05:30", false],
    ["2026-12-25T00:00:00+05:30", true],
    ["2027-01-01T23:59:59+05:30", true],
    ["2027-01-02T00:00:00+05:30", false],
  ])("%s: %s", (at, on) => expect(offerOn(Date.parse(at))).toBe(on));
  it("is in the WhatsApp message only while it runs", () => {
    expect(requestMessage("id-1", valid, true)).toContain(OFFER.title);
    expect(requestMessage("id-1", valid, false)).not.toMatch(/offer|off/i);
  });
  it("lets its budgets through", async () => {
    expect((await postRequest(post({ ...valid, budget: OFFER.budgets[0] }))).status).toBe(200);
  });
});

describe("feedback", () => {
  it("needs a rating and a message; consent is off unless it is exactly true", async () => {
    expect((await postFeedback(post({ rating: 6, message: "Nice" }))).status).toBe(400);
    expect((await postFeedback(post({ rating: 5, message: "" }))).status).toBe(400);
    expect((await postFeedback(post({ rating: 5, message: "Nice", consent: "on" }))).status).toBe(200);
    expect(store.feedback).toEqual([{ rating: 5, message: "Nice", name: null, phoneModel: null, consent: false }]);
  });
});
