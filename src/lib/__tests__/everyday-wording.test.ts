import { describe, expect, it } from "vitest";
import { withoutModel } from "@/lib/fallback/asks";
import { checklistItems } from "@/lib/composer/brief";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import type { Proposal } from "@/lib/schema";

/** What becomes of words that a model calls Confirmed. */
function labelled(text: string, quote: string) {
  const claim: Proposal = { dimension: "features", claim: quote, status: "Confirmed", sourceQuote: quote };
  const at = text.indexOf(quote);
  return buildReview(text, [claim]).items.filter((i) => i.span && i.span[0] < at + quote.length && i.span[1] > at).some((i) => i.status === "Confirmed") ? "Confirmed" : "held back";
}

describe("instead of and rather than", () => {
  it.each([
    ["As discussed we'll go with 6 pages instead of 8.", "6 pages"],
    ["A price list instead of the shop.", "A price list"],
    ["Add a booking form rather than a phone number.", "booking form"],
  ])("do not touch what comes before them: %s", (text, quote) => expect(labelled(text, quote)).toBe("Confirmed"));

  it.each([
    ["A price list instead of the shop.", "shop"],
    ["Instead of a blog, add a news page.", "blog"],
    ["We'd take a gallery rather than a forum.", "forum"],
    ["No blog, a gallery instead of the shop.", "blog"],
  ])("still rule out what follows: %s", (text, quote) => expect(labelled(text, quote)).toBe("held back"));
});

describe("material the client has", () => {
  const list = (text: string) => checklistItems(buildReview(text, [{ dimension: "content", claim: text, status: "Confirmed", sourceQuote: text }]).items).map((i) => i.sourceQuote);

  it.each(["We have photos to edit and upload", "We have menus in Word that need typing up"])("stays on the checklist with work to do: %s", (text) => expect(list(text)).toEqual([text]));
  it.each(["We have the logo", "Photos are ready", "We have photos to share"])("is nothing to tick off: %s", (text) => expect(list(text)).toEqual([]));
});

describe("a drop-off is a place or a number, not a refusal", () => {
  it.each([
    ["An app with pickup and drop-off for our laundry.", "pickup and drop-off"],
    ["Fix the checkout drop-off, then the product filters.", "product filters"],
    ["Parents choose drop offs on a map.", "map"],
  ])("%s", (text, quote) => expect(labelled(text, quote)).toBe("Confirmed"));

  it("still hears a real drop", () => {
    expect(labelled("Please drop the careers page.", "careers page")).toBe("held back");
    expect(labelled("Drop the news section and the careers page.", "news section")).toBe("held back");
  });
});

describe("doubt at the end of the words themselves", () => {
  it.each([
    ["What we want:\n- a shop\n- something for Instagram maybe??", "something for Instagram maybe??"],
    ["We need a shop. A blog perhaps?", "A blog perhaps?"],
    ["Launch in April. Podcast page?? idk.", "Podcast page??"],
    ["We need a shop.\n- Podcast page?", "Podcast page?"],
    ["Not sure yet about quantity, ask the printer.", "quantity"],
    ["We're not sure yet on the gallery.", "gallery"],
  ])("%s", (text, quote) => expect(labelled(text, quote)).toBe("held back"));

  it.each([
    ["Can you build a site with a map??", "a site with a map??"],
    ["Can you make a logo?", "a logo?"],
    ["We need a shop with a map!", "a map!"],
  ])("a question that asks for the work is no doubt: %s", (text, quote) => expect(labelled(text, quote)).toBe("Confirmed"));
});

describe("the checklist holds work, not what the client has already done", () => {
  const listed = (text: string, quote: string) =>
    checklistItems(buildReview(text, [{ dimension: "content", claim: quote, status: "Confirmed", sourceQuote: quote }]).items).map((i) => i.sourceQuote);

  it.each([
    ["We need a website. Photos are ready.", "Photos are ready"],
    ["We need a website. The text is already written.", "The text is already written"],
    ["We need a website. We have the logo and 40 photos.", "We have the logo and 40 photos"],
    ["We need a website. I've got all the recipes.", "I've got all the recipes"],
  ])("leaves out: %s", (text, quote) => expect(listed(text, quote)).not.toContain(quote));

  it.each([
    ["We need a website with product photos.", "product photos"],
    ["We need a website. We have to write the text.", "We have to write the text"],
    ["We need ready-made captions.", "ready-made captions"],
  ])("keeps: %s", (text, quote) => expect(listed(text, quote)).toContain(quote));
});

describe("the built-in rules", () => {
  const quotes = (text: string, of?: string) => withoutModel(text).filter((p) => !of || p.dimension === of).map((p) => p.sourceQuote);

  it("do not take the client's question to you for a wish", () => {
    const found = quotes("We need a website. How long would it take and what do you need from us to start?");
    expect(found.join("|")).not.toMatch(/from us|to start/);
    expect(quotes("We need a map and a gallery.")).toEqual(expect.arrayContaining(["map", "gallery"]));
  });

  it("read a line of a list that ends in a remark", () => {
    const list = "What we want:\n- home and shop\n- a delivery area checker (we only deliver within 15 km)\n- a gallery (twelve photos)";
    expect(quotes(list)).toContain("a delivery area checker");
    expect(quotes(list).join("|")).toContain("gallery");
  });

  it.each([
    ["Budget is around 60-70k, has to be live before Onam.", "60-70k"],
    ["Budget 40k to 50k.", "40k to 50k"],
    ["Something warm. Can pay 8k.", "8k"],
    ["We can spend up to 90k on this.", "90k"],
    ["Happy to pay 1200 for a good one.", "1200"],
    ["need a logo pls, can pay 2k", "2k"],
    ["I'd be happy to pay 30k for this.", "30k"],
    ["I'm happy to pay you around 1.5 lakh.", "1.5 lakh"],
  ])("find the budget in: %s", (text, amount) => {
    const found = rulesOnly(text).filter((p) => p.dimension === "constraints").map((p) => p.sourceQuote);
    expect(found.join("|")).toContain(amount);
  });

  it.each([
    "We have 30k followers on Instagram.",
    "Our run is 10k, starting at the beach.",
    "A run of 5k and 10k in March.",
    "It should handle 20k visitors.",
    "With this portal we can pay 5000 artists on time.",
    // What the client's own customers pay is no budget.
    "Shoppers can pay 999 on delivery.",
    "Each guest will pay 1500 at the door.",
    "Buyers can pay 5k in advance.",
    "You can pay 500 at the counter.",
    "Customers pick a slot, can pay 2000 at the counter.",
    "Members log in, can pay 5k in advance.",
    "The app shows who can pay 5000 or more.",
    "We will pay 100% upfront.",
    "We can spend 200 long days with you.",
    "Members can spend 300 hours a year here.",
    // Money or metres: nobody can tell, so nobody is told.
    "Site for our run, before Diwali, 30k",
  ])("find no budget in: %s", (text) => expect(rulesOnly(text).filter((p) => p.dimension === "constraints")).toEqual([]));
});
