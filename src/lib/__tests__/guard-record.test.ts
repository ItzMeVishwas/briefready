import { describe, expect, it } from "vitest";
import { initialState, parseSaved, reduce } from "../workspace/state";
import { rulesOnly } from "../fallback/rulesOnly";
import { buildReview } from "../review";

const text = "Need a landing page. Email asha@example.com";
const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
const telemetry = { engine: "rules-only", ...counts, vagueCount: vagueTerms.length, cached: false, latencyMs: 1 };
const reviewed = (guarded: boolean) =>
  ({ type: "reviewed", text, guarded, response: { items, vagueTerms, telemetry } }) as const;

describe("what the review was sent with", () => {
  it("does not change when PII Guard is switched on afterwards", () => {
    const sentRaw = reduce(reduce(initialState, { type: "pii", on: false }), reviewed(false));
    const later = reduce(sentRaw, { type: "pii", on: true });
    expect(later.piiOn).toBe(true);
    expect(later.reviewed?.guarded).toBe(false);
  });

  it("records what was sent, not the switch at the time the answer arrives", () => {
    const flippedMidway = reduce(initialState, { type: "pii", on: true });
    expect(reduce(flippedMidway, reviewed(false)).reviewed?.guarded).toBe(false);
  });

  it("survives a saved session", () => {
    const saved = JSON.stringify(reduce(initialState, reviewed(false)));
    expect(parseSaved(saved)?.reviewed?.guarded).toBe(false);
  });
});
