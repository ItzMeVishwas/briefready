import { describe, expect, it } from "vitest";
import { rulesOnly } from "../fallback/rulesOnly";
import { buildReview } from "../review";
import { hasEdits, initialState, reduce, type Action } from "../workspace/state";

const text = "Need a landing page with a booking form";
const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
const telemetry = { engine: "rules-only", ...counts, vagueCount: vagueTerms.length, cached: false, latencyMs: 1 };
const review: Action = { type: "reviewed", text, response: { items, vagueTerms, telemetry } };
const fresh = reduce(initialState, review);

describe("work that a new review would replace", () => {
  it("is nothing on a fresh review", () => {
    expect(hasEdits(fresh)).toBe(false);
  });

  it.each<[string, Action]>([
    ["a status change", { type: "override", id: items.find((i) => i.span)!.id, status: "Unclear" }],
    ["a brief edit", { type: "editBrief", id: "timeline", text: "1 June" }],
    ["a ticked deliverable", { type: "toggleCheck", id: "x" }],
    ["an added deliverable", { type: "addCheck", text: "Logo" }],
    ["an unticked question", { type: "toggleQuestion", id: "x" }],
    ["an added question", { type: "addQuestion", priority: "P1", text: "Who hosts it?" }],
  ])("includes %s", (_, action) => {
    expect(hasEdits(reduce(fresh, action))).toBe(true);
  });

  it("comes back whole, with the message it belongs to", () => {
    const edited = reduce(fresh, { type: "editBrief", id: "timeline", text: "1 June" });
    const replaced = reduce(reduce(edited, { type: "draft", text: "Need a logo" }), review);
    expect(hasEdits(replaced)).toBe(false);
    expect(reduce(replaced, { type: "restore", state: edited })).toEqual(edited);
  });
});
