import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";

const propose = (dimension: Proposal["dimension"], quote: string): Proposal => ({
  dimension, claim: quote, status: "Confirmed", sourceQuote: quote,
});

describe("a limit filed as the definition of done", () => {
  const text = "Need a landing page. Make it mobile-friendly.";
  const { items, vagueTerms } = buildReview(text, [propose("deliverables", "landing page"), propose("done", "mobile-friendly")]);

  it("moves to Constraints with its proof", () => {
    const moved = items.find((i) => i.sourceQuote === "mobile-friendly");
    expect(moved).toMatchObject({ dimension: "constraints", status: "Confirmed" });
    expect(text.slice(...moved!.span!)).toBe("mobile-friendly");
  });

  it("leaves Definition of Done open, so the sign-off question is asked", () => {
    expect(items.filter((i) => i.dimension === "done").map((i) => i.status)).toEqual(["Missing"]);
    expect(composeQuestions(items, vagueTerms).map((q) => q.id)).toContain("done-missing");
  });

  it("is listed once when the model files it under both", () => {
    const both = buildReview(text, [propose("constraints", "mobile-friendly"), propose("done", "mobile-friendly")]);
    expect(both.items.filter((i) => i.sourceQuote === "mobile-friendly")).toHaveLength(1);
  });

  it("keeps a real finish line where it is", () => {
    const done = "It is done when the site is mobile-friendly and approved by Asha.";
    const [item] = buildReview(done, [propose("done", "done when the site is mobile-friendly")]).items.filter((i) => i.dimension === "done");
    expect(item).toMatchObject({ status: "Confirmed", sourceQuote: "done when the site is mobile-friendly" });
  });
});
