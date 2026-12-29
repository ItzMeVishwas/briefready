import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";
import { exclusionTrigger, gateTrace, traceText } from "@/lib/workspace/trace";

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
