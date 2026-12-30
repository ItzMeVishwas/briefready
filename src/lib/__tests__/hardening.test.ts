import { describe, expect, it, vi } from "vitest";
import nextConfig from "../../../next.config";
import { DIMENSION_IDS, type DimensionId } from "@/lib/dimensions";
import { proofReport } from "@/lib/composer/proof-report";
import { maskPII } from "@/lib/pii/masker";
import { buildReview } from "@/lib/review";
import type { Span } from "@/lib/schema";
import { createReviewHandler } from "@/lib/server/reviewHandler";
import { checkShared, openShared, packShared, type SharedBrief } from "@/lib/share/shared-brief";
import { initialState, reduce } from "@/lib/workspace/state";

const extract = vi.fn(async () => ({ engine: "openai/gpt-oss-120b", proposals: [] }));
const send = (headers: Record<string, string>, body: BodyInit = JSON.stringify({ text: "Need a website" })) =>
  createReviewHandler(extract)(new Request("https://briefready.test/api/review", { method: "POST", headers, body, duplex: "half" } as RequestInit));

describe("who may ask for a review", () => {
  it("answers the app's own page", async () => {
    expect((await send({ "sec-fetch-site": "same-origin", origin: "https://briefready.test", host: "briefready.test" })).status).toBe(200);
    expect((await send({ origin: "https://briefready.test", host: "briefready.test" })).status).toBe(200);
  });

  it("knows its own page behind a server that passes the request on, and with the port written out", async () => {
    expect((await send({ origin: "https://briefready.test", host: "10.0.0.7:3000", "x-forwarded-host": "briefready.test" })).status).toBe(200);
    expect((await send({ origin: "https://briefready.test", host: "briefready.test:443" })).status).toBe(200);
    expect((await send({ origin: "https://evil.test", host: "10.0.0.7:3000", "x-forwarded-host": "briefready.test" })).status).toBe(403);
  });

  it("answers a script that is no browser", async () => expect((await send({})).status).toBe(200));

  it("does not let another website spend the visitor's reviews", async () => {
    extract.mockClear();
    expect((await send({ "sec-fetch-site": "cross-site", origin: "https://evil.test", host: "briefready.test" })).status).toBe(403);
    expect((await send({ origin: "https://evil.test", host: "briefready.test" })).status).toBe(403);
    expect((await send({ origin: "null", host: "briefready.test" })).status).toBe(403);
    expect(extract).not.toHaveBeenCalled();
  });
});

describe("a request without an end", () => {
  it("is cut off after what a message can be, even when it does not say how long it is", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(out) {
        sent += 16_000;
        out.enqueue(new Uint8Array(16_000).fill(32));
        if (sent > 5_000_000) out.close();
      },
    });
    const response = await send({}, endless);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("too_long");
    expect(sent).toBeLessThan(200_000);
  });

  it("still reads a long message in many languages", async () => {
    expect((await send({}, JSON.stringify({ text: "\u0935\u0947\u092c\u0938\u093e\u0907\u091f ".repeat(700) }))).status).toBe(200);
  });
});

describe("a page that shows this app inside itself", () => {
  it("is refused, so nobody can lay their own buttons over it", async () => {
    const [{ headers }] = await nextConfig.headers!();
    const value = (key: string) => headers.find((h) => h.key.toLowerCase() === key)?.value;
    expect(value("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(value("x-frame-options")).toBe("DENY");
  });
});

const link = (message: string, id: DimensionId, lines: SharedBrief["parts"][number]["lines"]): SharedBrief => ({
  message, checklist: [], questions: [],
  parts: DIMENSION_IDS.map((part) => ({ id: part, lines: part === id ? lines : [] })),
});
const at = (message: string, words: string): Span => [message.indexOf(words), message.indexOf(words) + words.length];

describe("a brief link made by somebody else", () => {
  const message = "We cannot go above $150000. We need a cartoon mascot and a caf\u00e9 page.";
  const proof = (words: string) => checkShared(link(message, "constraints", [{ text: words, at: at(message, words) }])).parts.flatMap((p) => p.lines)[0].proof;

  it("cannot pass off half a word or half a number as the client's", () => {
    expect(proof("$15000")).toBe("not found");
    expect(proof("cart")).toBe("not found");
    expect(proof("caf")).toBe("not found");
    expect(proof("toon mascot")).toBe("not found");
  });

  it("still finds whole words", () => {
    expect(proof("cartoon mascot")).toBe("found");
    expect(proof("caf\u00e9 page")).toBe("found");
  });

  it("does not open with more lines than any brief has", async () => {
    const line = { text: "a", at: [3, 4] as Span };
    const many = { ...link("no a, ".repeat(900), "features", []), parts: DIMENSION_IDS.map((id) => ({ id, lines: Array.from({ length: 199 }, () => line) })) };
    expect(await openShared((await packShared(many))!)).toBeNull();
  });

  it("is checked in a moment, however it was made", () => {
    const text = "no a, ".repeat(3_000);
    const lines = Array.from({ length: 200 }, (_, i) => ({ text: "a", at: [6 * i + 3, 6 * i + 4] as Span }));
    const from = performance.now();
    checkShared(link(text, "features", lines));
    expect(performance.now() - from).toBeLessThan(2_500);
  });
});

describe("a client who writes Markdown", () => {
  it("cannot put a picture, a link or a tag into the proof report", () => {
    const text = "Need a ![logo](http://evil.test/p.png) page, a [form](javascript:alert) and an <img src=x> gallery *now*";
    const claims = [["deliverables", "![logo](http://evil.test/p.png) page"], ["features", "[form](javascript:alert)"], ["content", "<img src=x> gallery"]] as const;
    const review = buildReview(text, claims.map(([dimension, q]) => ({ dimension, claim: q, status: "Confirmed" as const, sourceQuote: q })));
    const { items, vagueTerms, ...counts } = review;
    const state = reduce(initialState, {
      type: "reviewed", text,
      response: { items, vagueTerms, telemetry: { engine: "x", ...counts, vagueCount: 0, cached: false, latencyMs: 1, reviewedAt: "2026-12-31T00:00:00.000Z" } },
    });
    const report = proofReport(state, null);
    expect(report).toContain("logo");
    expect(report).not.toMatch(/(?<!\\)\]\(/);
    expect(report).not.toMatch(/(?<!\\)<img/);
  });
});

describe("phone numbers as people type them", () => {
  it.each([
    "(020) 7946 0958", "9876 543 210", "+91/9876543210", "+91  98765  43210", "+91 98765  43210", "98 7654 3210",
    "\u096f\u096e\u096d\u096c\u096b \u096a\u0969\u0968\u0967\u0966", "\u06f0\u06f9\u06f1\u06f2 \u06f3\u06f4\u06f5 \u06f6\u06f7\u06f8\u06f9",
  ])("hides %s", (value) => expect(maskPII(`Call ${value} today`, []).masked).toBe("Call [PHONE_1] today"));

  it.each(["Budget 60000 - 75000", "Rs 90000-95000 is fine", "Open 9 to 5, 7 days", "pages 12 to 14 of 2027", "9000 or 9500 for 200 photos", "Launch 14 02 2027"])(
    "leaves %s alone", (text) => expect(maskPII(text, []).masked).toBe(text),
  );
});
