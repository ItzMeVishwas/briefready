import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { extractionSchema, type Proposal } from "@/lib/schema";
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

  it("stops asking about budget once an amount is proven", () => {
    expect(text(ask("A blog for $900.", ["constraints", "$900"]), "constraints-missing")).toBeUndefined();
  });

  it.each(["Mobile-friendly design", "SEO optimised"])("still asks who signs off when %s is filed as done", (quote) => {
    expect(text(ask(`A blog. ${quote}.`, ["done", quote]), "done-missing")).toBeDefined();
  });

  it.each(["done when the form works", "approved by Asha", "Asha signs it off"])("accepts %s as the finish line", (quote) => {
    expect(text(ask(`A blog, ${quote}.`, ["done", quote]), "done-missing")).toBeUndefined();
  });
});
