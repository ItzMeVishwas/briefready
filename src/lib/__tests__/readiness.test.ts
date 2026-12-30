import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { DIMENSION_IDS } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { briefCitations, readiness } from "@/lib/workspace/readiness";
import { briefRows, effectiveItems, initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";

function review(text: string): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
  const telemetry = { engine: "fixture", vagueCount: vagueTerms.length, cached: false, latencyMs: 0, ...counts };
  return reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
const salon = review(SAMPLES[1].text);

describe("readiness", () => {
  it("says a thin request is not ready, and counts what is open", () => {
    const verdict = readiness(salon);
    expect(verdict.ready).toBe(false);
    expect(verdict.open).toBeGreaterThan(0);
    expect(verdict.open).toBeLessThanOrEqual(verdict.total);
    expect(verdict.questions).toBeGreaterThan(0);
  });

  it("counts only the questions that will be sent", () => {
    const skipped = reduce(salon, { type: "toggleQuestion", id: "timeline-unclear" });
    expect(readiness(skipped).questions).toBe(readiness(salon).questions - 1);
  });

  it("becomes ready once every part is written", () => {
    const written = DIMENSION_IDS.reduce((s, id) => reduce(s, { type: "editBrief", id, text: `Agreed ${id}` }), salon);
    expect(readiness(written)).toMatchObject({ ready: true, open: 0 });
  });
});

describe("brief citations", () => {
  it("points every proven line at the client's exact words", () => {
    const cited = briefCitations(salon);
    expect(cited.features).toHaveLength(1);
    const [{ from, to }] = cited.features;
    expect(SAMPLES[1].text.slice(from - 1, to)).toBe("booking form");
  });

  it("says which line of the brief it proves, past lines that have no proof", () => {
    const text = "We need a booking form, a gallery and online payments.";
    const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
    const read = reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry: { engine: "test", vagueCount: 0, cached: false, latencyMs: 1, ...counts } } });
    const lines = briefRows(read).find((r) => r.id === "features")!.text.split("\n");
    expect(lines.length).toBeGreaterThan(1);
    for (const { line, from, to } of briefCitations(read).features) expect(lines[line].toLowerCase()).toBe(text.slice(from - 1, to).toLowerCase());
    // The first line is now answered by the client, so it has words but no place in the message.
    const first = effectiveItems(read).find((i) => i.dimension === "features" && i.status === "Confirmed")!;
    const own = reduce(read, { type: "override", id: first.id, status: "Missing" });
    const left = briefRows(own).find((r) => r.id === "features")!.text.split("\n");
    for (const { line, from, to } of briefCitations(own).features) expect(left[line].toLowerCase()).toBe(text.slice(from - 1, to).toLowerCase());
  });

  it("cites nothing for a part that is not confirmed", () => {
    expect(briefCitations(salon).content).toEqual([]);
  });

  it("drops the citation when the user rewrites the line", () => {
    const edited = reduce(salon, { type: "editBrief", id: "features", text: "Booking with deposits" });
    expect(briefCitations(edited).features).toEqual([]);
  });
});
