import { describe, expect, it } from "vitest";
import { itemText } from "@/lib/composer/brief";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { extractionSchema } from "@/lib/schema";
import recorded from "./fixtures/recorded-groq.json";

/** Real responses from all three Groq models, recorded 29 December 2026. No quota is used here. */
const runs = recorded.map(({ model, sample, items }) => {
  const text = SAMPLES.find((s) => s.id === sample)!.text;
  return { model, sample, ...buildReview(text, extractionSchema.parse({ items }).items) };
});
const EXPECTED_CONFIRMED: Record<string, string[]> = {
  "case-1": ["website"],
  "case-2": ["landing page", "booking form", "mobile-friendly"],
  "case-3": ["course pages", "student testimonials", "WhatsApp inquiry button"],
  "case-4": ["booking form"],
};

describe("recorded Groq output through the gate", () => {
  it("covers every model on every sample", () => expect(runs).toHaveLength(12));

  it.each(runs)("$model on $sample confirms only solid facts", ({ sample, items }) => {
    const confirmed = items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote);
    expect(confirmed).toEqual(expect.arrayContaining(EXPECTED_CONFIRMED[sample]));
    for (const loose of ["clean", "modern", "quickly", "ASAP", "fresh", "blog", "newsletter"])
      expect(confirmed.join(" ")).not.toContain(loose);
  });

  it.each(runs.filter((r) => r.sample === "case-4"))("$model flags the case 4 exclusions", ({ items }) => {
    const excluded = items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote).join(" ");
    expect(excluded).toContain("blog");
    expect(excluded).toContain("newsletter");
  });

  it.each(runs.filter((r) => r.sample === "case-2"))("$model keeps the whole soft date", ({ items }) => {
    expect(items.map((i) => i.sourceQuote)).toContain("next week if possible");
  });
});

describe("confirmed exclusions in the brief", () => {
  const item = (label: string) => ({ ...runs[0].items[0], label, exclusionFlag: true });
  it("reads as an exclusion, without doubling the wording", () => {
    expect(itemText(item("Blog"))).toBe("Not included: Blog");
    expect(itemText(item("Don\u2019t include a blog"))).toBe("Don\u2019t include a blog");
    expect(itemText(item("No newsletter"))).toBe("No newsletter");
  });
});
