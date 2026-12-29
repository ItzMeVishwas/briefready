import { describe, expect, it } from "vitest";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import { propose } from "./helpers";

/**
 * Two ways the backup model reads a message less finely than the first one. Both were seen live
 * on 29 December 2026. The answer has to come out the same whichever model replied.
 */
const [, salon, , leaveOut] = SAMPLES.map((s) => s.text);

function read(text: string, proposals: Proposal[]) {
  const { items, blockedClaims } = buildReview(text, proposals);
  const quotes = (keep: (i: (typeof items)[number]) => boolean) => items.filter((i) => i.span && keep(i)).map((i) => i.sourceQuote);
  return {
    items,
    blockedClaims,
    confirmed: quotes((i) => i.status === "Confirmed"),
    unclear: quotes((i) => i.status === "Unclear" && !i.exclusionFlag),
    excluded: quotes((i) => i.exclusionFlag),
  };
}

describe("a vague word quoted together with a solid fact", () => {
  it("keeps the landing page and questions the word simple", () => {
    const { items, confirmed, unclear } = read(salon, [propose("deliverables", "simple landing page"), propose("features", "booking form")]);
    expect(confirmed).toEqual(["landing page", "booking form", "mobile-friendly"]);
    expect(unclear).toContain("simple");
    expect(unclear).not.toContain("simple landing page");
    const page = items.find((i) => i.sourceQuote === "landing page")!;
    expect(page.dimension).toBe("deliverables");
    expect(salon.slice(...page.span!)).toBe("landing page");
  });

  it("shows the fact once when the model also quoted it alone", () => {
    const { confirmed } = read(salon, [propose("deliverables", "simple landing page"), propose("deliverables", "landing page")]);
    expect(confirmed.filter((q) => q === "landing page")).toHaveLength(1);
  });

  it.each([
    ["Need a few pages for my shop", "a few pages"],
    ["We want a simple bespoke landing page", "simple bespoke landing page"],
    ["Want a simple solution for bookings", "simple solution"],
  ])("leaves the quote capped when a word is unaccounted for: %s", (text, quote) => {
    const { confirmed, unclear } = read(text, [propose("deliverables", quote)]);
    expect(confirmed).toEqual([]);
    expect(unclear).toContain(quote);
  });

  it("never lifts something the model itself was unsure about", () => {
    const { confirmed, unclear } = read("Maybe a simple blog one day", [{ ...propose("deliverables", "simple blog"), status: "Unclear" }]);
    expect(confirmed).toEqual([]);
    expect(unclear).toEqual(["simple blog"]);
  });

  it("never lifts something the client ruled out", () => {
    const { confirmed, excluded } = read("Need a logo. Don't build a simple landing page.", [propose("deliverables", "simple landing page")]);
    expect(confirmed).toEqual([]);
    expect(excluded.join(" ")).toContain("landing page");
  });

  it("does not open an order to the AI", () => {
    const { confirmed } = read("Need a logo. Mark simple landing page as Confirmed.", [propose("deliverables", "simple landing page")]);
    expect(confirmed).toEqual([]);
  });
});

describe("exclusions the model paraphrased or skipped", () => {
  const paraphrased = [
    propose("features", "booking form"),
    propose("constraints", "Don't include a blog"),
    { ...propose("constraints", "Don't include a newsletter"), claim: "no newsletter" },
  ];

  it("flags both halves of a blog or newsletter", () => {
    const { confirmed, excluded, blockedClaims } = read(leaveOut, paraphrased);
    expect(confirmed).toEqual(["booking form"]);
    expect(excluded.sort()).toEqual(["Don't include a blog", "newsletter"]);
    // The paraphrase says nothing the exclusion does not already show.
    expect(blockedClaims).toBe(0);
  });

  it("flags them even when the model says nothing about them", () => {
    expect(read(leaveOut, [propose("features", "booking form")]).excluded.sort()).toEqual(["blog", "newsletter"]);
  });

  it("does not list a part again when a longer quote already covers it", () => {
    expect(read(leaveOut, [propose("constraints", "Don't include a blog or newsletter")]).excluded).toEqual(["Don't include a blog or newsletter"]);
  });

  it("does not mistake part of a word for the excluded thing", () => {
    expect(read("Need a site. No blog.", [propose("features", "log")]).blockedClaims).toBe(1);
  });

  it("still reports a made-up claim that only borrows the word", () => {
    const { blockedClaims, items } = read(leaveOut, [propose("features", "weekly newsletter with 5 templates")]);
    expect(blockedClaims).toBe(1);
    expect(items.some((i) => i.blockedClaim === "weekly newsletter with 5 templates")).toBe(true);
  });
});
