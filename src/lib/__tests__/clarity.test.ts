import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import { scopeClarity } from "@/lib/workspace/clarity";
import { effectiveItems, initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";
import { propose } from "./helpers";

function reviewed(text: string, proposals: Proposal[]): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, proposals);
  const telemetry = { engine: "test", vagueCount: vagueTerms.length, cached: false, latencyMs: 1, ...counts };
  return reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
const part = (s: WorkspaceState, id: string) => scopeClarity(s).parts.find((p) => p.id === id)!.state;

describe("scopeClarity", () => {
  const base = reviewed(SAMPLES[1].text, [propose("features", "booking form")]);

  it("counts only dimensions with proof and nothing left open", () => {
    const clarity = scopeClarity(base);
    expect(clarity.parts).toHaveLength(7);
    expect(clarity).toMatchObject({ settled: 1, total: 7, percent: 14 });
    expect(part(base, "features")).toBe("confirmed");
    expect(part(base, "timeline")).toBe("unclear");
    expect(part(base, "responsibilities")).toBe("missing");
  });

  it("does not count a dimension that is part confirmed and part unclear", () => {
    const s = reviewed(SAMPLES[3].text, [propose("features", "booking form"), propose("features", "blog")]);
    expect(part(s, "features")).toBe("unclear");
    expect(scopeClarity(s)).toMatchObject({ settled: 0, partly: 1 });
  });

  it("says a part is partly settled only when its brief line already holds something", () => {
    // The salon message proves "mobile-friendly" but also says "simple", and both are limits.
    expect(part(base, "constraints")).toBe("unclear");
    expect(scopeClarity(base).partly).toBe(1);
    expect(scopeClarity(reviewed("Need a booking form, ASAP", [propose("features", "booking form")])).partly).toBe(0);
  });

  it("rises when the user fills in a field that read To be confirmed, and falls back when they clear it", () => {
    const filled = reduce(base, { type: "editBrief", id: "timeline", text: "12 January" });
    expect(scopeClarity(filled).settled).toBe(2);
    expect(part(filled, "timeline")).toBe("user");
    expect(scopeClarity(reduce(filled, { type: "editBrief", id: "timeline", text: "" })).settled).toBe(1);
  });

  it("follows status overrides in both directions", () => {
    const id = effectiveItems(base).find((i) => i.sourceQuote === "booking form")!.id;
    expect(scopeClarity(reduce(base, { type: "override", id, status: "Unclear" })).settled).toBe(0);
    const open = effectiveItems(base).filter((i) => i.dimension === "timeline");
    const settled = open.reduce((s, i) => reduce(s, { type: "override", id: i.id, status: "Confirmed" }), base);
    expect(part(settled, "timeline")).toBe("user");
  });

  it("is zero before any review", () => {
    expect(scopeClarity(initialState)).toMatchObject({ settled: 0, percent: 0 });
  });
});
