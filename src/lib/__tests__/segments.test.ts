import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { segmentText } from "@/lib/workspace/segments";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";
import { propose } from "./helpers";

const segmentsOf = (text: string, proposals = rulesOnly(text)) => {
  const { items, vagueTerms } = buildReview(text, proposals);
  return segmentText(text, items.map((i) => ({ ...i, byUser: false })), vagueTerms);
};

describe("highlight segments", () => {
  it.each(ADVERSARIAL_CASES)("rebuilds the exact message with no gaps or overlaps: $name", (c) => {
    const segments = segmentsOf(c.text);
    expect(segments.map((s) => s.text).join("")).toBe(c.text);
    segments.slice(1).forEach((s, i) => expect(s.start).toBe(segments[i].start + segments[i].text.length));
  });

  it("splits overlapping highlights and puts the most specific item first", () => {
    const segments = segmentsOf("a simple bespoke landing page", [
      propose("deliverables", "simple bespoke landing page"), propose("deliverables", "landing page"),
    ]);
    expect(segments.map((s) => [s.text, s.items.map((i) => i.sourceQuote), s.vague?.term])).toEqual([
      ["a ", [], undefined],
      ["simple", ["simple bespoke landing page"], "simple"],
      [" bespoke ", ["simple bespoke landing page"], undefined],
      ["landing page", ["landing page", "simple bespoke landing page"], undefined],
    ]);
  });

  it("links every vague term to a review item", () => {
    for (const c of ADVERSARIAL_CASES)
      for (const s of segmentsOf(c.text)) if (s.vague) expect(s.items.length).toBeGreaterThan(0);
  });
});
