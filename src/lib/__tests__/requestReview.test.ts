import { describe, expect, it, vi } from "vitest";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { createReviewHandler } from "@/lib/server/reviewHandler";

const TEXT = "Asha here, asha@glow.example or +91 98765 43210. Glow needs a booking form.";
const server = () => {
  const handle = createReviewHandler(async (text) => ({ engine: "test-model", proposals: rulesOnly(text) }));
  return vi.fn(async (url: string, init: RequestInit) => handle(new Request(`http://test${url}`, init)));
};
const bodyOf = (f: ReturnType<typeof server>) => f.mock.calls[0][1].body as string;

describe("review request from the browser", () => {
  it("sends only masked text and maps highlights back to the original", async () => {
    const fetcher = server();
    const review = await requestReview(TEXT, { piiOn: true, names: ["Asha", "Glow"] }, fetcher);
    expect(bodyOf(fetcher)).not.toMatch(/asha|glow|98765/i);
    expect(bodyOf(fetcher)).toContain("[NAME_1] here, [EMAIL_1] or [PHONE_1]");
    const item = review.items.find((i) => i.sourceQuote === "booking form")!;
    expect(TEXT.slice(...item.span!)).toBe("booking form");
  });

  it("sends the text as written when the guard is off", async () => {
    const fetcher = server();
    await requestReview(TEXT, { piiOn: false, names: ["Asha"] }, fetcher);
    expect(JSON.parse(bodyOf(fetcher)).text).toBe(TEXT);
  });

  it.each([
    ["the network fails", async () => { throw new TypeError("offline"); }],
    ["the server errors", async () => new Response("oops", { status: 500 })],
    ["the rate limit is hit", async () => Response.json({ error: { message: "slow" } }, { status: 429 })],
    ["the response is malformed", async () => Response.json({ items: "?" })],
  ])("falls back to local rules when %s", async (_, fetcher) => {
    const review = await requestReview(TEXT, { piiOn: true, names: [] }, fetcher);
    expect(review.telemetry.engine).toBe("rules-only");
    expect(review.items.find((i) => i.sourceQuote === "booking form")?.status).toBe("Confirmed");
  });

  it("explains input problems instead of hiding them", async () => {
    const fetcher = server();
    await expect(requestReview("  ", { piiOn: true, names: [] }, fetcher)).rejects.toThrow(ReviewInputError);
    await expect(requestReview("a".repeat(6001), { piiOn: true, names: [] }, fetcher)).rejects.toThrow(/6,000/);
    await expect(requestReview("Al ".repeat(1500), { piiOn: true, names: ["Al"] }, fetcher)).rejects.toThrow(/mask/i);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("passes on a cancellation rather than falling back", async () => {
    const abort = new AbortController();
    abort.abort();
    const fetcher = async () => { throw new DOMException("aborted", "AbortError"); };
    await expect(requestReview(TEXT, { piiOn: true, names: [] }, fetcher, abort.signal)).rejects.toThrow("aborted");
  });
});
