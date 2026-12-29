import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { extractionSchema, type Proposal } from "@/lib/schema";
import { effectiveItems, initialState, questionRows, reduce } from "@/lib/workspace/state";
import recorded from "./fixtures/recorded-groq.json";

const ask = (text: string, ...proposals: Array<[Proposal["dimension"], string]>) => {
  const { items, vagueTerms } = buildReview(
    text,
    proposals.map(([dimension, quote]) => ({ dimension, claim: quote, status: "Confirmed", sourceQuote: quote })),
  );
  return composeQuestions(items, vagueTerms);
};
const text = (questions: ReturnType<typeof ask>, id: string) => questions.find((q) => q.id === id)?.text;

describe("a proven fact never hides a different gap", () => {
  it.each(recorded.filter((r) => r.sample === "case-2"))("$model asks the salon about budget and sign-off", ({ items }) => {
    const review = buildReview(SAMPLES[1].text, extractionSchema.parse({ items }).items);
    const ids = composeQuestions(review.items, review.vagueTerms).map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(["constraints-missing", "done-missing"]));
  });

  it("asks about budget alone once a platform is named", () => {
    const question = text(ask("A blog on WordPress.", ["constraints", "WordPress"]), "constraints-missing");
    expect(question).toMatch(/budget/);
    expect(question).not.toMatch(/platforms/);
  });

  it.each(["$900", "50k budget", "under 50,000", "5 lakh max", "budget of 5000"])("stops asking about budget once %s is proven", (quote) => {
    expect(text(ask(`A blog, ${quote}.`, ["constraints", quote]), "constraints-missing")).toBeUndefined();
  });

  it("does not take a number of visitors for a budget", () => {
    expect(text(ask("A blog for 10,000 visitors.", ["constraints", "10,000 visitors"]), "constraints-missing")).toBeDefined();
  });

  it.each(["Mobile-friendly design", "SEO optimised", "Complete redesign", "get it done properly", "tell our success story"])("still asks who signs off when %s is filed as done", (quote) => {
    expect(text(ask(`A blog. ${quote}.`, ["done", quote]), "done-missing")).toBeDefined();
  });

  it.each(["done when the form works", "approved by Asha", "Asha signs it off", "finished once Asha approves"])("accepts %s as the finish line", (quote) => {
    expect(text(ask(`A blog, ${quote}.`, ["done", quote]), "done-missing")).toBeUndefined();
  });
});

describe("a status change by the user", () => {
  const salon = SAMPLES[1].text;
  const { items, vagueTerms, ...counts } = buildReview(salon, []);
  const telemetry = { engine: "fixture", vagueCount: vagueTerms.length, cached: false, latencyMs: 0, ...counts };
  const fresh = reduce(initialState, { type: "reviewed", text: salon, response: { items, vagueTerms, telemetry } });
  const confirm = (quote: string, label?: string) => {
    const { id } = effectiveItems(fresh).find((i) => i.sourceQuote === quote)!;
    return questionRows(reduce(fresh, { type: "override", id, status: "Confirmed", label })).map((q) => q.id);
  };

  it("keeps the unrelated question when a vague word is only confirmed", () => {
    expect(confirm("simple")).toContain("constraints-missing");
    expect(confirm("clean")).toContain("done-missing");
  });

  it("answers the question when the user writes the detail", () => {
    expect(confirm("clean", "Asha checks the form on her phone")).not.toContain("done-missing");
  });
});

describe("a limit the model overlooked", () => {
  it("is still confirmed, once, with its own words as proof", () => {
    const proposals: Proposal[] = [{ dimension: "constraints", claim: "x", status: "Confirmed", sourceQuote: "clean and mobile-friendly" }];
    for (const given of [[], proposals]) {
      const found = buildReview(SAMPLES[1].text, given).items.filter((i) => i.sourceQuote === "mobile-friendly");
      expect(found).toMatchObject([{ dimension: "constraints", status: "Confirmed" }]);
    }
  });

  it("stays an exclusion when the client rules it out", () => {
    const found = buildReview("A blog, but don't use WordPress.", []).items.filter((i) => i.sourceQuote?.toLowerCase() === "wordpress");
    expect(found).toMatchObject([{ status: "Unclear", exclusionFlag: true }]);
  });
});
