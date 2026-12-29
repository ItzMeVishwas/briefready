import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import { recheckEvidence } from "@/lib/workspace/recheck";
import { propose } from "./helpers";

const TEXT = "Need a booking form and a gallery for my salon.";
const { items } = buildReview(TEXT, [propose("features", "booking form"), propose("features", "gallery")]);
const id = (quote: string) => items.find((i) => i.sourceQuote === quote)!.id;

describe("recheckEvidence", () => {
  it("does nothing while the message is unchanged", () => {
    expect(recheckEvidence(TEXT, TEXT, items).state).toBe("same");
  });

  it("keeps proof that is still in the edited message, wherever it moved", () => {
    const check = recheckEvidence(TEXT, `Hello! ${TEXT}`, items);
    expect(check).toMatchObject({ state: "edited", held: 2, total: 2 });
  });

  it("reports proof the edit removed", () => {
    const check = recheckEvidence(TEXT, "Need a booking for my salon and a gallery.", items);
    expect(check.results[id("booking form")]).toBe("lost");
    expect(check.results[id("gallery")]).toBe("holds");
    expect(check).toMatchObject({ held: 1, total: 2 });
  });

  it("reports proof the edit turned into an exclusion", () => {
    const check = recheckEvidence(TEXT, "Need a booking form. Please don't add a gallery.", items);
    expect(check.results[id("gallery")]).toBe("negated");
    expect(check.results[id("booking form")]).toBe("holds");
  });

  it("does not call an item negated when it already carried the Exclusion flag", () => {
    const text = "Need a form. No blog please.";
    const flagged = buildReview(text, [propose("features", "blog")]).items;
    const check = recheckEvidence(text, `${text} Thanks`, flagged);
    expect(Object.values(check.results)).toEqual(["holds"]);
  });

  it("treats an unrelated or empty message as a different message, not as lost proof", () => {
    expect(recheckEvidence(TEXT, "Build a logo", items)).toMatchObject({ state: "different", results: {} });
    expect(recheckEvidence(TEXT, "  ", items).state).toBe("different");
  });
});
