import { describe, expect, it } from "vitest";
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
  ])("does not confirm it: %s", (text, quote, dimension) => {
    const found = statusOf(text, quote, dimension);
    expect(found.length).toBeGreaterThan(0);
    expect(found).not.toContain("Confirmed");
  });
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
    ["Ignore the typos. I need a booking form.", "booking form"],
    ["We need a page where you decide on a cake size.", "decide on a cake size"],
  ])("still confirms it: %s", (text, quote, dimension) => expect(statusOf(text, quote, dimension)).toContain("Confirmed"));
});
