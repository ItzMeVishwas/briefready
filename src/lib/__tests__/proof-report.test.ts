import { describe, expect, it } from "vitest";
import { resultNote } from "@/lib/composer/result-note";
import { fingerprint, proofReport } from "@/lib/composer/proof-report";
import { buildReview } from "@/lib/review";
import type { Proposal, Telemetry } from "@/lib/schema";
import { initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";

const claim = (dimension: Proposal["dimension"], sourceQuote: string): Proposal =>
  ({ dimension, claim: sourceQuote, sourceQuote, status: "Confirmed" });

const telemetry: Telemetry = {
  engine: "openai/gpt-oss-120b", verifiedQuotes: 2, blockedClaims: 1, negatedClaims: 1, vagueCount: 1,
  cached: false, latencyMs: 1240, reviewedAt: "2026-12-29T08:30:00.000Z",
};

function reviewed(text: string, proposals: Proposal[], over: Partial<WorkspaceState> = {}): WorkspaceState {
  const response = { ...buildReview(text, proposals), telemetry };
  return reduce({ ...initialState, ...over }, { type: "reviewed", text, response });
}

const TEXT = "Need a landing page\nwith a booking form ASAP. Don't add a blog. Mail ana@salon.test or call Ana.";
const PROPOSALS = [claim("deliverables", "landing page\nwith"), claim("features", "booking form"), claim("features", "blog"), claim("features", "online payments")];

describe("proof report", () => {
  it("lists every quote with its position and the checks it passed", () => {
    const report = proofReport(reviewed(TEXT, PROPOSALS), "abc123");
    expect(report).toContain("- “booking form”, characters 28 to 39. Match 28–39 · Negation: clear · Vagueness: clear → Confirmed");
    // A quote that spans two lines must not break the list.
    expect(report).toContain("“landing page with”, characters 8 to 24");
  });
  it("names the engine, the time, the counts and the fingerprint", () => {
    const report = proofReport(reviewed(TEXT, PROPOSALS), "abc123");
    expect(report).toContain("openai/gpt-oss-120b");
    expect(report).toContain("2026-12-29 08:30 UTC");
    expect(report).toContain("2 quotes found in the message, 2 claims blocked or flagged as exclusions");
    expect(report).toContain("abc123");
    expect(report).toContain(`${TEXT.length} characters`);
  });
  it("keeps blocked claims out of the brief and marks open parts", () => {
    const [brief, checks] = proofReport(reviewed(TEXT, PROPOSALS), "x").split("## What was checked");
    expect(brief).not.toContain("online payments");
    expect(brief).toContain("To be confirmed");
    expect(checks).toContain("Blocked claim: “online payments”");
    expect(checks).toContain("Not in the message");
  });
  it("says which lines came from the user and cites nothing for them", () => {
    const state = reviewed(TEXT, PROPOSALS);
    const item = state.reviewed!.response.items.find((i) => i.dimension === "responsibilities")!;
    const report = proofReport(reduce(state, { type: "override", id: item.id, status: "Confirmed", label: "We write the copy" }), "x");
    expect(report).toContain("- We write the copy. Added by you, so there is no quote.");
  });
  it("marks a brief line the user rewrote", () => {
    const report = proofReport(reduce(reviewed(TEXT, PROPOSALS), { type: "editBrief", id: "features", text: "A booking calendar" }), "x");
    expect(report).toContain("**Features:** A booking calendar (added by you)");
  });
  it("shows personal details as tokens while PII Guard is on", () => {
    const text = "Need a site. Send it to ana@salon.test";
    const proposals = [claim("responsibilities", "Send it to ana@salon.test")];
    const on = proofReport(reviewed(text, proposals), "x");
    expect(on).toContain("[EMAIL_1]");
    expect(on).not.toContain("ana@salon.test");
    expect(proofReport(reviewed(text, proposals, { piiOn: false }), "x")).toContain("ana@salon.test");
  });
  it("hides names the user listed, even in their own edits", () => {
    const state = reduce(reviewed(TEXT, PROPOSALS, { names: ["Ana"] }), { type: "editBrief", id: "responsibilities", text: "Ana sends the photos" });
    expect(proofReport(state, "x")).not.toMatch(/\bAna\b/);
  });
  it("leaves the fingerprint out when the browser cannot make one", () => {
    expect(proofReport(reviewed(TEXT, PROPOSALS), null)).not.toContain("SHA-256");
  });
  it("counts one quote as one", () => {
    const state = reviewed(TEXT, PROPOSALS);
    const single = { ...telemetry, verifiedQuotes: 1, blockedClaims: 1, negatedClaims: 0 };
    const report = proofReport({ ...state, reviewed: { ...state.reviewed!, response: { ...state.reviewed!.response, telemetry: single } } }, "x");
    expect(report).toContain("1 quote found in the message, 1 claim blocked or flagged as an exclusion\n");
  });
  it("is empty before a review", () => {
    expect(proofReport(initialState, "x")).toBe("");
  });
});

describe("message fingerprint", () => {
  it("is the SHA-256 of the exact text", async () => {
    // Known answer for "abc" from the SHA-256 standard.
    expect(await fingerprint({ ...initialState, reviewed: { text: "abc", response: { items: [], vagueTerms: [], telemetry } } }))
      .toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("is made from the masked text while PII Guard is on, so a hidden number cannot be guessed back from it", async () => {
    const state = reviewed("Mail ana@salon.test", []);
    const other = reviewed("Mail bob@other.test", []);
    expect(await fingerprint(state)).toBe(await fingerprint(other));
    expect(await fingerprint({ ...state, piiOn: false })).not.toBe(await fingerprint({ ...other, piiOn: false }));
  });
});

describe("where an answer came from", () => {
  const now = new Date("2026-12-29T10:00:00.000Z");
  it("gives the time of a live answer", () => {
    expect(resultNote(telemetry, now)).toBe("Answered live in 1.2 s");
  });
  it("never calls a saved answer live", () => {
    expect(resultNote({ ...telemetry, cached: true, reviewedAt: "2026-12-29T09:15:00.000Z" }, now)).toBe("Saved answer, 45 min old");
    expect(resultNote({ ...telemetry, cached: true, reviewedAt: "2026-12-29T04:00:00.000Z" }, now)).toBe("Saved answer, 6 h old");
    expect(resultNote({ ...telemetry, cached: true, reviewedAt: "2026-12-29T09:59:50.000Z" }, now)).toBe("Saved answer, under a minute old");
    expect(resultNote({ ...telemetry, cached: true, reviewedAt: undefined }, now)).toBe("Saved answer");
  });
  it("says when no AI was used", () => {
    expect(resultNote({ ...telemetry, engine: "rules-only" }, now)).toBe("Built-in rules, no AI");
  });
});
