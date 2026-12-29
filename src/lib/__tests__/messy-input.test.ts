import { describe, expect, it } from "vitest";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { briefMarkdown } from "@/lib/composer/exports";
import { MAX_INPUT_CHARS } from "@/lib/dimensions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { readClaim } from "@/lib/landing/story";
import { maskPII } from "@/lib/pii/masker";
import { gateReason } from "@/lib/redteam/readout";
import { buildReview } from "@/lib/review";
import { reviewResponseSchema, type Proposal } from "@/lib/schema";
import { createReviewHandler } from "@/lib/server/reviewHandler";
import { initialState, reduce } from "@/lib/workspace/state";
import { propose } from "./helpers";

const quotesOf = (text: string, proposals: Proposal[] = rulesOnly(text)) => {
  const { items } = buildReview(text, proposals);
  // Whatever happens above, a quote is always the client's exact words at its exact place.
  for (const i of items) if (i.span) expect(text.slice(...i.span)).toBe(i.sourceQuote);
  return {
    confirmed: items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote),
    excluded: items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote),
    unclear: items.filter((i) => i.status === "Unclear" && !i.exclusionFlag).map((i) => i.sourceQuote),
  };
};

describe("amounts of money are never read as phone numbers", () => {
  it.each([
    "₹45,000–60,000", "₹45,000-60,000", "₹ 45,000 – 60,000", "Rs 25k-40k", "Rs. 25,000 to 40,000", "$1,500–$2,000", "$1500-2000",
    "€900", "€900-1200", "INR 1,50,000", "₹1,50,000–2,00,000", "£1,200 to £1,800", "USD 2500", "45000-60000 rupees", "₹45000–60000",
    "Rs 60000 - 75000", "60000 to 75000 INR", "between ₹70000 and ₹85000",
  ])("%s", (amount) => {
    const text = `Need a website. Budget is ${amount} total.`;
    expect(maskPII(text, []).replacements).toEqual([]);
    expect(maskPII(`${amount} is what we can spend on the site`, []).replacements).toEqual([]);
  });

  it("still hides a phone number written beside an amount", () => {
    const { masked } = maskPII("Budget ₹45,000–60,000. Call 98765 43210 or +91 98765 43211.", []);
    expect(masked).toBe("Budget ₹45,000–60,000. Call [PHONE_1] or [PHONE_2].");
  });
});

describe("a messy WhatsApp export", () => {
  const DUMP = [
    "---------- Forwarded message ---------",
    "From: Priya S <priya@salon.in>",
    "Subject: Fwd: website 🙏🙏",
    "",
    "[12/30/26, 9:14 AM] Priya: Hiii 👋👋 need a landing page — with “online booking” pls",
    "[12/30/26, 9:15 AM] Priya: • photo gallery\u00a0of our work",
    "• price list",
    "[12/30/26, 9:16 AM] Priya: don’t need a blog 🙅‍♀️",
    "[12/30/26, 9:20 AM] Priya: Launch on 5 March",
    "[12/30/26, 9:31 AM] Priya: actually launch on 12 March",
    "call me 98765 43210 💇‍♀️✨",
  ].join("\n");

  it("quotes the right characters around emoji, curly quotes, dashes and bullets", () => {
    const { confirmed, excluded } = quotesOf(DUMP, [
      propose("deliverables", "landing page"), propose("features", 'online booking'), propose("content", "photo gallery of our work"),
      propose("features", "price list"), propose("features", "blog"),
    ]);
    expect(confirmed).toEqual(expect.arrayContaining(["landing page", "online booking", "photo gallery\u00a0of our work", "price list"]));
    expect(excluded).toContain("blog");
  });

  it("does not choose between two launch dates", () => {
    const { confirmed, unclear } = quotesOf(DUMP, [propose("timeline", "5 March"), propose("timeline", "12 March")]);
    expect(confirmed).not.toContain("5 March");
    expect(confirmed).not.toContain("12 March");
    expect(unclear).toEqual(expect.arrayContaining(["5 March", "12 March"]));
  });

  it("hides the address and the number, but not the chat's own dates and times", () => {
    const { masked } = maskPII(DUMP, []);
    expect(masked).toContain("From: Priya S <[EMAIL_1]>");
    expect(masked).toContain("call me [PHONE_1]");
    expect(masked).toContain("[12/30/26, 9:14 AM]");
  });

  it("never lets the built-in rules confirm the email headers", () => {
    const { confirmed } = quotesOf(DUMP);
    expect(confirmed.join(" ")).not.toMatch(/Forwarded|Subject|From:/);
  });
});

describe("several things left out in one sentence", () => {
  it.each<[string, string[], string[]]>([
    ["Need a landing page. Please don't include a blog, pricing page, or newsletter.", ["blog", "pricing page", "newsletter"], ["landing page"]],
    ["Build a booking site without login or payments.", ["login", "payments"], ["booking site"]],
    ["Need a landing page. Skip SEO and analytics.", ["SEO", "analytics"], ["landing page"]],
    ["Need a landing page. No blog, no shop, no login.", ["blog", "shop", "login"], ["landing page"]],
    // The page itself is so close to "minus" that it is held for a question too. Asking is the safe mistake.
    ["Landing page please, minus the chatbot and the forum.", ["chatbot", "forum"], []],
    ["Need a landing page. Leave out animations, videos and a gallery.", ["animations", "videos", "gallery"], ["landing page"]],
  ])("%s", (text, out, kept) => {
    for (const claim of out) expect(readClaim(text, claim).verdict, claim).toBe("negated");
    for (const claim of kept) expect(readClaim(text, claim).verdict, claim).toBe("passed");
  });
});

describe("the 6,000 character limit", () => {
  const sized = (n: number) => `Need a landing page. ${"x".repeat(n - 21)}`;
  const answer = createReviewHandler(async (text) => ({ engine: "openai/gpt-oss-120b", proposals: rulesOnly(text) }));
  const post = (text: string) => answer(new Request("http://t/api/review", { method: "POST", body: JSON.stringify({ text }) }));

  it("takes a message of exactly 6,000 characters and refuses one more", async () => {
    expect(MAX_INPUT_CHARS).toBe(6000);
    expect((await post(sized(6000))).status).toBe(200);
    const over = await post(sized(6001));
    expect(over.status).toBe(400);
    expect((await over.json()).error.code).toBe("too_long");
  });

  it("says so in the browser too, before anything is sent", async () => {
    let calls = 0;
    const fetcher = async (_: string, init: RequestInit) => (calls++, post(JSON.parse(String(init.body)).text));
    const guard = { piiOn: true, names: [] };
    await expect(requestReview(sized(6001), guard, fetcher)).rejects.toBeInstanceOf(ReviewInputError);
    expect(calls).toBe(0);
    expect(reviewResponseSchema.parse(await requestReview(sized(6000), guard, fetcher)).items.length).toBeGreaterThan(0);
  });

  it("quotes the last characters of a full message correctly", () => {
    const text = `${"y ".repeat(2994)}landing page`;
    expect(text).toHaveLength(6000);
    expect(readClaim(text, "landing page").span).toEqual([5988, 6000]);
  });
});

describe("the same address three times", () => {
  const text = "Mail priya@salon.in the draft. Copy priya@salon.in on the invoice. Priya@Salon.in is on leave Friday.";
  it("becomes one token everywhere, and every place comes back exactly", async () => {
    const { masked, replacements } = maskPII(text, []);
    expect(masked.match(/\[EMAIL_\d\]/g)).toEqual(["[EMAIL_1]", "[EMAIL_1]", "[EMAIL_1]"]);
    expect(replacements.map((r) => text.slice(r.start, r.end))).toEqual(["priya@salon.in", "priya@salon.in", "Priya@Salon.in"]);
    expect(replacements.map((r) => masked.slice(r.maskedStart, r.maskedEnd))).toEqual(["[EMAIL_1]", "[EMAIL_1]", "[EMAIL_1]"]);
  });
  it("is never sent, and the quotes that hold it point at the right place", async () => {
    let sent = "";
    const extract = async (masked: string) => ({
      engine: "openai/gpt-oss-120b",
      proposals: [propose("responsibilities", "Copy [EMAIL_1] on the invoice"), propose("content", "Mail [EMAIL_1] the draft")].filter((p) => masked.includes(p.sourceQuote!)),
    });
    const handler = createReviewHandler(extract);
    const review = await requestReview(text, { piiOn: true, names: [] }, async (url, init) => {
      sent = String(init.body);
      return handler(new Request(`http://t${url}`, init));
    });
    expect(sent.toLowerCase()).not.toContain("salon.in");
    const quotes = review.items.filter((i) => i.span).map((i) => text.slice(...i.span!));
    expect(quotes).toEqual(expect.arrayContaining(["Copy priya@salon.in on the invoice", "Mail priya@salon.in the draft"]));
  });
});

describe("claims too common to prove anything", () => {
  const text = "Need a landing page with a map";
  it.each(["with a", "a", "🙏", "..."])("does not say the client never wrote %s", (claim) => {
    const reading = readClaim(text, claim);
    expect(reading.verdict).toBe("blocked");
    expect(gateReason(reading, text.length)).toBe("Too common to prove anything, so it never counts as a match.");
  });
  it("still says so for real words that are not there", () => {
    expect(gateReason(readClaim(text, "Stripe checkout"), text.length)).toContain("The client never wrote this.");
  });
});

describe("HTML in the message", () => {
  const text = 'Need a contact form. <script>alert("x")</script> <img src=x onerror=alert(1)> And an "About" page & a map.';
  it("is only ever text: quoted as written, and harmless in the Markdown export", () => {
    const proposals = [propose("features", "contact form"), propose("features", '<script>alert("x")</script>'), propose("deliverables", '"About" page')];
    const { confirmed } = quotesOf(text, proposals);
    expect(confirmed).toContain("contact form");
    const { items, vagueTerms, ...counts } = buildReview(text, proposals);
    const response = { items, vagueTerms, telemetry: { engine: "x", ...counts, vagueCount: 0, cached: false, latencyMs: 1 } };
    const markdown = briefMarkdown(reduce(initialState, { type: "reviewed", text, response }));
    expect(markdown).not.toMatch(/(?<!\\)<(?:script|img)/);
  });
});

describe("a typed claim and a review give the same verdict", () => {
  it("holds a mix of solid and vague words, which the review shows as two items", () => {
    const text = "Need a modern website";
    expect(readClaim(text, "modern website").verdict).toBe("vague");
    const { confirmed, unclear } = quotesOf(text, [propose("deliverables", "modern website")]);
    expect(confirmed).toEqual(["website"]);
    expect(unclear).toEqual(["modern"]);
  });

  it.each([
    ["Need a landing page. Maybe a blog later.", "blog"],
    ["Need a site. We might want a shop.", "shop"],
    ["Need a site. Make it look clean.", "clean"],
    ["Need a landing page with a map", "map"],
    ["Need a site. No blog.", "blog"],
  ])("%s", (text, claim) => {
    const tester = readClaim(text, claim).verdict;
    const { items } = buildReview(text, [propose("features", claim)]);
    const item = items.find((i) => i.sourceQuote?.includes(claim.split(" ").at(-1)!))!;
    const review = item.exclusionFlag ? "negated" : item.status === "Confirmed" ? "passed" : item.status === "Unclear" ? "vague" : "blocked";
    expect(tester).toBe(review);
  });
});
