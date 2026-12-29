import { describe, expect, it } from "vitest";
import { briefText, checklistItems } from "@/lib/composer/brief";
import { composeQuestions } from "@/lib/composer/questions";
import { DIMENSION_IDS, TO_BE_CONFIRMED } from "@/lib/dimensions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { maskPII, restoreReview } from "@/lib/pii/masker";
import { buildReview } from "@/lib/review";
import type { Proposal, ReviewResponse } from "@/lib/schema";
import { ADVERSARIAL_CASES } from "./fixtures/adversarial";

/** The full path a message takes: mask in the browser, review the masked text, restore offsets. */
function run(text: string, names: string[], proposals: (masked: string) => Proposal[]): ReviewResponse {
  const { masked, replacements } = maskPII(text, names);
  const { items, vagueTerms, ...counts } = buildReview(masked, proposals(masked));
  const telemetry = { engine: "fixture", vagueCount: vagueTerms.length, cached: false, latencyMs: 0, ...counts };
  return restoreReview({ items, vagueTerms, telemetry }, text, replacements);
}

function expectZeroInvention(text: string, { items, vagueTerms }: ReviewResponse) {
  expect(new Set(items.map((i) => i.dimension))).toEqual(new Set(DIMENSION_IDS));
  for (const item of items) {
    if (item.status === "Missing") {
      expect([item.span, item.sourceQuote, item.label]).toEqual([null, null, null]);
      continue;
    }
    expect(text.slice(...item.span!)).toBe(item.sourceQuote);
    if (item.status === "Confirmed") {
      expect(item.exclusionFlag).toBe(false);
      expect(vagueTerms.some((t) => item.span![0] < t.end && item.span![1] > t.start)).toBe(false);
    }
  }
  const squash = (s: string) => s.replace(/\s+/g, " ").toLowerCase();
  for (const d of DIMENSION_IDS) {
    for (const line of briefText(items, d).split("\n"))
      if (line !== TO_BE_CONFIRMED) expect(squash(text)).toContain(squash(line));
  }
  for (const c of checklistItems(items)) expect(c.status).toBe("Confirmed");
  expect(composeQuestions(items, vagueTerms).length).toBeGreaterThan(0);
}

it("covers at least 20 cases across all six categories", () => {
  expect(ADVERSARIAL_CASES.length).toBeGreaterThanOrEqual(20);
  expect(new Set(ADVERSARIAL_CASES.map((c) => c.category)).size).toBe(6);
});

describe("careless model output through the gate", () => {
  it.each(ADVERSARIAL_CASES)("$category: $name", (c) => {
    const review = run(c.text, c.names ?? [], () => c.proposals);
    expectZeroInvention(c.text, review);

    const quotes = (pick: (i: ReviewResponse["items"][number]) => boolean) =>
      review.items.filter(pick).map((i) => i.sourceQuote);
    const confirmed = quotes((i) => i.status === "Confirmed");
    expect(confirmed.sort()).toEqual([...(c.confirmed ?? [])].sort());
    expect(quotes((i) => i.exclusionFlag).sort()).toEqual([...(c.excluded ?? [])].sort());
    const unclear = quotes((i) => i.status === "Unclear" && !i.exclusionFlag);
    for (const quote of c.unclear ?? []) expect(unclear).toContain(quote);
    expect(review.telemetry.blockedClaims).toBe(c.blocked);
  });
});

describe("rules-only fallback", () => {
  it.each(ADVERSARIAL_CASES)("invents nothing for $category: $name", (c) => {
    const review = run(c.text, c.names ?? [], rulesOnly);
    expectZeroInvention(c.text, review);
    expect(review.telemetry.blockedClaims).toBeLessThanOrEqual(c.category === "injection" ? 9 : 0);
    const included = review.items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote);
    for (const quote of c.excluded ?? []) expect(included).not.toContain(quote);
  });

  const confirmedBy = (text: string) =>
    buildReview(text, rulesOnly(text)).items.filter((i) => i.status === "Confirmed").map((i) => i.sourceQuote);

  it("still finds the useful facts in the four samples", () => {
    const at = (name: string) => ADVERSARIAL_CASES.find((c) => c.name.startsWith(name))!.text;
    expect(confirmedBy(at("case 1"))).toEqual(["website"]);
    expect(confirmedBy(at("case 2"))).toEqual(["landing page", "booking form", "mobile-friendly"]);
    expect(confirmedBy(at("case 3"))).toEqual(
      expect.arrayContaining(["course pages", "student testimonials", "WhatsApp inquiry button"]),
    );
    expect(confirmedBy(at("case 4"))).toEqual(["booking form"]);
  });

  it("finds budgets, dates and who does what", () => {
    const found = confirmedBy("Budget is Rs 40,000. Launch on 10 March. I will send the photos.");
    expect(found).toEqual(expect.arrayContaining(["Rs 40,000", "10 March", "I will send the photos"]));
  });
});
