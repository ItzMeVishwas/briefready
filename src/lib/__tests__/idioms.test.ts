import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import type { DimensionId } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";

/** What the review makes of a quote when a careless model calls it Confirmed. */
function statusOf(text: string, sourceQuote: string, dimension: DimensionId = "features") {
  const { items } = buildReview(text, [{ dimension, sourceQuote, claim: sourceQuote, status: "Confirmed" } as Proposal]);
  return items.filter((i) => i.sourceQuote?.includes(sourceQuote)).map((i) => i.status);
}

describe("saying no, or not yet, without the usual words", () => {
  it.each<[string, string, DimensionId?]>([
    ["Our accountant talked us out of online payments.", "online payments"],
    ["We tried a newsletter once and it was a waste of time.", "newsletter"],
    ["I'm on the fence about a booking form.", "booking form"],
    ["The dashboard idea got vetoed by my boss.", "dashboard"],
    ["A live chat sounds nice in theory.", "live chat"],
    ["My nephew keeps pushing for a mobile app, ignore him.", "mobile app", "deliverables"],
    ["We'll decide on the gallery once we see the design.", "gallery"],
    ["The blog can go.", "blog"],
    ["Budget was $3,000 last year but things have changed.", "$3,000", "constraints"],
    ["We closed our online store in March.", "online store", "deliverables"],
    ["Tempted by a forum, but let's see how the first month goes.", "forum"],
    ["You mentioned a WhatsApp button on the call, I'm still thinking.", "WhatsApp button"],
    ["Scratch the contact form, people just ring us.", "contact form"],
    ["Shopify is too expensive for us.", "Shopify", "constraints"],
    ["Not a fan of the search bar.", "search bar"],
    ["We need a blog. Scratch that.", "blog"],
    ["The blog is on hold.", "blog"],
    ["The loyalty program is on ice until summer.", "loyalty program"],
    ["Gift cards are a conversation for another day.", "Gift cards"],
    ["The jury is out on multi-language support.", "multi-language support"],
    ["Instagram feed: pass.", "Instagram feed"],
    ["Instagram feed: pass.", "Instagram feed: pass"],
    ["We had a quote for $8,000 elsewhere and nearly fainted.", "$8,000", "constraints"],
    // The same three as the live model quoted them, with the doubt inside the quote.
    ["We had a quote for $8,000 elsewhere and nearly fainted.", "$8,000 elsewhere", "constraints"],
    ["The jury is out on multi-language support.", "The jury is out on multi-language support"],
    ["Customer reviews would be asking for trouble.", "Customer reviews would be asking for trouble"],
    ["Customer reviews would be asking for trouble.", "Customer reviews"],
  ])("does not confirm it: %s", (text, quote, dimension) => {
    const found = statusOf(text, quote, dimension);
    expect(found.length).toBeGreaterThan(0);
    expect(found).not.toContain("Confirmed");
  });
});

it("still asks for a budget when the only price is another company's", () => {
  const text = "Please build us a site. We had a quote for $8,000 elsewhere and nearly fainted.";
  const quote = (dimension: DimensionId, sourceQuote: string) => ({ dimension, sourceQuote, claim: sourceQuote, status: "Confirmed" }) as Proposal;
  const { items, vagueTerms } = buildReview(text, [quote("deliverables", "build us a site"), quote("constraints", "$8,000 elsewhere")]);
  expect(composeQuestions(items, vagueTerms).map((q) => q.text).join("\n")).toMatch(/budget/i);
});

describe("the same words when nothing is refused", () => {
  it.each<[string, string, DimensionId?]>([
    ["Build it from scratch with a contact form.", "contact form"],
    ["Our garden fence shop needs a booking form.", "booking form"],
    ["We closed a funding round and need a website.", "website", "deliverables"],
    ["We teach music theory and need a gallery.", "gallery"],
    ["Add a gallery, we're still deciding on the logo.", "gallery"],
    ["Budget is $3,000 for this year.", "$3,000", "constraints"],
    ["It isn't a big job: a portfolio site with a blog.", "portfolio site", "deliverables"],
    ["We don't have a site yet, so we need a website with a map and live chat.", "website", "deliverables"],
    ["We don't mind the colours, but a contact form is a must.", "contact form"],
    ["Visitors buy a day pass.", "day pass"],
    ["Show which orders are on hold.", "Show which orders are on hold"],
    ["A page for people looking elsewhere in Europe.", "A page for people looking elsewhere in Europe", "deliverables"],
    ["Show hold music on the phone line and add a map.", "map"],
    ["We have a budget of $8,000 for this.", "$8,000", "constraints"],
    ["Ignore the typos. I need a booking form.", "booking form"],
    ["We need a page where you decide on a cake size.", "decide on a cake size"],
  ])("still confirms it: %s", (text, quote, dimension) => expect(statusOf(text, quote, dimension)).toContain("Confirmed"));
});
