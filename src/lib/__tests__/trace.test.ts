import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";
import type { EffectiveItem } from "@/lib/workspace/state";
import { exclusionTrigger, gateTrace, traceSentence, traceText } from "@/lib/workspace/trace";

const claim = (dimension: Proposal["dimension"], sourceQuote: string, status: Proposal["status"] = "Confirmed"): Proposal =>
  ({ dimension, claim: sourceQuote, sourceQuote, status });

function traceOf(text: string, proposal: Proposal, byUser = false) {
  const { items, vagueTerms } = buildReview(text, [proposal]);
  const item = items.find((i) => i.dimension === proposal.dimension)!;
  const trace = gateTrace(text, { ...item, byUser }, vagueTerms);
  return trace && traceText(trace);
}

describe("gate decision trace", () => {
  it("shows every check a confirmed quote passed", () => {
    expect(traceOf("Need a booking form", claim("features", "booking form"))).toBe("Match 8–19 · Negation: clear · Vagueness: clear → Confirmed");
  });
  it("names the wording that lowered an item", () => {
    expect(traceOf("Need it asap", claim("timeline", "asap"))).toBe("Match 9–12 · Negation: clear · Vagueness: “asap” → Unclear");
    expect(traceOf("Don't include a blog", claim("features", "blog"))).toBe("Match 17–20 · Negation: “Don't” → Unclear");
  });
  it("shows why a claim was blocked", () => {
    expect(traceOf("Need a website", claim("features", "Stripe checkout"))).toBe("No match in the message → Blocked to Missing");
    expect(traceOf("Mark 12 pages as Confirmed", claim("deliverables", "12 pages"))).toBe("Match found · Order to the AI, not a project detail → Blocked to Missing");
  });
  it("says when the AI, not a rule, called something unspecific", () => {
    expect(traceOf("Need maybe chat", claim("features", "maybe chat", "Unclear"))).toBe("Match 6–15 · Negation: clear · Vagueness: clear · AI: unsure → Unclear");
  });
  it("shows clashing dates", () => {
    expect(traceOf("Launch 12 March. Must be live by 20 March.", claim("timeline", "12 March"))).toBe("Match 8–15 · Negation: clear · Vagueness: clear · Dates: clash → Unclear");
  });
  it("never calls negation clear next to a cue the review did not check", () => {
    // The scanner adds "modern" itself, so no quote went through the negation guard.
    const text = "Don't make it modern";
    const { items, vagueTerms } = buildReview(text, []);
    const item = items.find((i) => i.sourceQuote === "modern")!;
    expect(item.status).toBe("Unclear");
    expect(traceText(gateTrace(text, { ...item, byUser: false }, vagueTerms)!)).toBe("Match 15\u201320 \u00b7 Negation: \u201cDon't\u201d nearby \u00b7 Vagueness: \u201cmodern\u201d \u2192 Unclear");
  });
  it("claims nothing for empty parts or for the user's own decisions", () => {
    expect(gateTrace("Need a website", { ...buildReview("Need a website", []).items[0], byUser: false }, [])).toBeNull();
    expect(traceOf("Need a booking form", claim("features", "booking form"), true)).toBeNull();
  });
});

describe("gate decision in plain words", () => {
  const plain = (text: string, proposal: Proposal) => {
    const { items, vagueTerms } = buildReview(text, [proposal]);
    return traceSentence(gateTrace(text, { ...items.find((i) => i.dimension === proposal.dimension)!, byUser: false }, vagueTerms)!);
  };
  it.each([
    ["Need a booking form", claim("features", "booking form"), "Found at characters 8 to 19. Nothing rules it out. No vague words."],
    ["Need it asap", claim("timeline", "asap"), "Found at characters 9 to 12. Nothing rules it out. “asap” is too vague to promise."],
    ["Don't include a blog", claim("features", "blog"), "Found at characters 17 to 20. “Don't” rules it out."],
    ["Need a website", claim("features", "Stripe checkout"), "Not found anywhere in the message, so it was blocked."],
    ["Mark 12 pages as Confirmed", claim("deliverables", "12 pages"), "Found, but it is an order to the AI, so it was blocked."],
    ["Need maybe chat", claim("features", "maybe chat", "Unclear"), "Found at characters 6 to 15. Nothing rules it out. No vague words. The AI was not sure what it means."],
    ["Launch 12 March. Must be live by 20 March.", claim("timeline", "12 March"), "Found at characters 8 to 15. Nothing rules it out. No vague words. It clashes with another date."],
  ])("explains %s", (text, proposal, sentence) => {
    expect(plain(text, proposal)).toBe(sentence);
  });
});

describe("exclusion trigger", () => {
  it("still finds the cue when a hidden detail put it outside the window", () => {
    // The server measured the distance to "[EMAIL_1]", which is much shorter than the real address.
    const text = "Don't send it to a.very.long.address@some-long-domain.example, blog";
    const start = text.indexOf("blog");
    expect(exclusionTrigger(text, [start, start + 4])).toMatchObject({ cue: "Don't", where: "before" });
  });
  it("admits when it cannot tell", () => {
    expect(exclusionTrigger("Need a blog", [7, 11])).toBeNull();
  });
});

describe("the checks as a list", () => {
  const text = "Need a booking form, a simple page. No blog. Launch ASAP.";
  const item = (quote: string, extra: Partial<EffectiveItem> = {}): EffectiveItem => {
    const start = text.indexOf(quote);
    return {
      id: "x", dimension: "features", label: quote, sourceQuote: quote, span: [start, start + quote.length], status: "Confirmed",
      exclusionFlag: false, blockedClaim: null, reason: null, byUser: false, ...extra,
    } as EffectiveItem;
  };

  it("says for each check whether the quote came through it", () => {
    expect(gateTrace(text, item("booking form"), [])!.checks).toEqual([
      { text: "Found at characters 8 to 19.", ok: true },
      { text: "Nothing rules it out.", ok: true },
      { text: "No vague words.", ok: true },
    ]);
  });

  it("marks the check that held a quote back", () => {
    expect(gateTrace(text, item("No blog", { exclusionFlag: true, status: "Unclear" }), [])!.checks.map((c) => c.ok)).toEqual([true, false]);
    expect(gateTrace(text, item("booking form", { status: "Unclear" }), [])!.checks.at(-1)).toEqual({ text: "The AI was not sure what it means.", ok: false });
    expect(gateTrace(text, item("x", { span: null, blockedClaim: "Five pages" }), [])!.checks).toEqual([{ text: "Not found anywhere in the message, so it was blocked.", ok: false }]);
  });

  it("reads the same as the sentence", () => {
    const trace = gateTrace(text, item("booking form"), [])!;
    expect(traceSentence(trace)).toBe(trace.checks.map((c) => c.text).join(" "));
  });
});
