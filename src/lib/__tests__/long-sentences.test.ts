import { describe, expect, it } from "vitest";
import type { DimensionId } from "@/lib/dimensions";
import { buildReview } from "@/lib/review";

const judge = (text: string, quote: string, dimension: DimensionId = "features") =>
  buildReview(text, [{ dimension, claim: quote, status: "Confirmed", sourceQuote: quote }]).items.find((i) => i.sourceQuote?.toLowerCase().includes(quote));

const REFUSED =
  "mega menu, animated intro, background music, dark mode switch, cookie wall, live chat, members forum, loyalty points, gift cards, referral codes, product quiz, photo competition, event calendar, staff directory, press room, store locator, currency switcher, price comparison, wish list, size guide, video backgrounds, parallax scrolling, pop-up banners, exit surveys, social feed, a podcast page, recipe archive, careers page, affiliate programme, newsletter, blog, booking system";

/** Found by a code review on 31 December 2026: a limit on how far the gate looks had let the end of a long list through. */
describe("a sentence that never seems to end", () => {
  it.each(["We don't need a ", "No ", "Without ", "Please skip the ", "Remove the "])("%s... refuses the last of thirty things as well as the first", (opening) => {
    const text = `${opening}${REFUSED}.\nWe need a home page.`;
    for (const thing of ["mega menu", "careers page", "newsletter", "blog", "booking system"]) {
      expect(judge(text, thing), thing).toMatchObject({ status: "Unclear", exclusionFlag: true });
    }
    expect(judge(text, "home page", "deliverables")?.status).toBe("Confirmed");
  });

  it("keeps the last wish of a long request that is put as a question", () => {
    const text =
      "Hi, can you build us a new website for our dance school with a home page for new parents, an about page with the story of the school, a page for every one of the six teachers with a short text and a portrait, a timetable that my colleague in the office can change without calling anybody, a price list for children and for adults, a page for the summer show with the tickets and the way to the theatre, a small shop for shoes and shirts, a contact form, online payments, a newsletter and a blog?";
    for (const thing of ["contact form", "online payments", "newsletter", "blog"]) expect(judge(text, thing)?.status, thing).toBe("Confirmed");
  });
});
