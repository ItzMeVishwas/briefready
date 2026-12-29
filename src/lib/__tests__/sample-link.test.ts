import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { ReviewResponse } from "@/lib/schema";
import { sampleHref, sampleToRun } from "@/lib/workspace/sample-link";
import { initialState, reduce, type WorkspaceState } from "@/lib/workspace/state";

function reviewed(text: string): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
  const response: ReviewResponse = {
    items, vagueTerms, telemetry: { engine: "fixture", vagueCount: vagueTerms.length, cached: false, latencyMs: 0, ...counts },
  };
  return reduce(initialState, { type: "reviewed", text, response });
}

describe("sample links", () => {
  it.each(SAMPLES)("runs $id on a cold visit", (sample) => {
    expect(sampleToRun(sample.id, initialState)).toBe(sample);
    expect(sampleHref(sample.id)).toBe(`/workspace?sample=${sample.id}`);
  });

  it.each([null, undefined, "", "case-9", "CASE-2", "<script>"])("ignores %s", (value) => {
    expect(sampleToRun(value, initialState)).toBeNull();
  });

  it("keeps a review of the same sample, so a reload never wipes edits", () => {
    expect(sampleToRun("case-2", reviewed(SAMPLES[1].text))).toBeNull();
  });

  it("still runs when the saved review is of another message", () => {
    expect(sampleToRun("case-2", reviewed("Need a logo."))).toBe(SAMPLES[1]);
  });
});
