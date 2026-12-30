import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { withoutModel } from "@/lib/fallback/asks";
import { buildReview } from "@/lib/review";

const status = (text: string, dimension: DimensionId, quote: string) =>
  buildReview(text, [{ dimension, claim: quote, status: "Confirmed", sourceQuote: quote }]).items.find((i) => i.sourceQuote === quote);

/** Found in messages the engine had never seen: ordinary words that were taken for a no. */
describe("words that look like a refusal and are none", () => {
  it.each<[string, DimensionId, string]>([
    ["We need an accessibility audit of our library website, tested against WCAG 2.2 AA with a screen reader.", "deliverables", "an accessibility audit of our library website"],
    ["Please check the invoices against the bank statement.", "deliverables", "check the invoices"],
    ["We close Dec 24 through Jan 2 so you'd paint while the kids are out.", "timeline", "We close Dec 24 through Jan 2"],
    ["The receipts are in a box, I'll drop it off Friday.", "responsibilities", "I'll drop it off Friday"],
    ["Type these columns: date, vendor, amount, GST no. 3 rupees per invoice.", "features", "date, vendor, amount, GST no"],
    ["The form asks for name, phone no and email.", "features", "name, phone no and email"],
    ["Patients tell us they cannot find the opening hours on their phone, and the contact form has been going to an old inbox.", "features", "contact form"],
    ["Customers can't read the menu, the photo gallery is too small.", "features", "photo gallery"],
  ])("%s", (text, dimension, quote) => expect(status(text, dimension, quote)).toMatchObject({ status: "Confirmed", exclusionFlag: false }));

  it.each<[string, DimensionId, string]>([
    ["My partner is against the blog.", "deliverables", "the blog"],
    ["The blog is out, just the shop please.", "deliverables", "The blog"],
    ["Drop the newsletter please.", "features", "the newsletter"],
    ["We can't find the budget for a blog.", "deliverables", "a blog"],
    ["Drop it, the gallery is too much.", "features", "the gallery"],
    ["GST invoice, no chat widget.", "features", "chat widget"],
  ])("still holds back: %s", (text, dimension, quote) => expect(status(text, dimension, quote)?.status).toBe("Unclear"));
});

describe("printed things that are there already", () => {
  const made = (text: string) => withoutModel(text).filter((p) => p.dimension === "deliverables").map((p) => p.sourceQuote);
  it.each(["The stickers with the codes are on the bikes since the summer.", "The flyers were printed last year.", "Our business cards are fine."])("%s", (text) => expect(made(text)).toEqual([]));
  it.each([["I also need the business cards by 4 May.", "business cards"], ["Can you design the flyer for our fair?", "flyer"], ["Stickers are what we need most.", "Stickers"]])("%s", (text, thing) =>
    expect(made(text).join(" | ")).toContain(thing));
});
