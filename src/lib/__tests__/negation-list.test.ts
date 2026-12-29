import { describe, expect, it } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { createNegationGuard } from "@/lib/gate/negation";
import { buildReview } from "@/lib/review";

/** Everything the built-in rules find, split by whether the gate let it through. */
function sorted(text: string) {
  const { items } = buildReview(text, rulesOnly(text));
  const quotes = (keep: (i: (typeof items)[number]) => boolean) => items.filter((i) => i.span && keep(i)).map((i) => i.sourceQuote);
  return { confirmed: quotes((i) => i.status === "Confirmed"), excluded: quotes((i) => i.exclusionFlag) };
}

describe("lists of things to leave out", () => {
  it("reaches the end of a list that runs past the 35-character window", () => {
    const { confirmed, excluded } = sorted(
      "Build a portfolio with case studies. Don't include a blog, pricing page, contact page, photo gallery, or newsletter.",
    );
    expect(excluded).toEqual(["blog", "pricing page", "contact page", "photo gallery", "newsletter"]);
    expect(confirmed).toEqual(["portfolio", "case studies"]);
  });

  it.each([
    "Don't include a blog, a pricing page, or a newsletter.",
    "We don't want a blog, a pricing page, a contact page or a newsletter.",
    "No blog, no pricing page, contact page, photo gallery and newsletter.",
    "Please skip the blog and the pricing page and the contact page and the newsletter.",
  ])("confirms nothing in: %s", (text) => {
    expect(sorted(text).confirmed).toEqual([]);
  });

  it.each([
    ["Please no popups, and we would really like a big photo gallery on it.", "photo gallery"],
    ["Don't worry about the colours or fonts, we mostly need a landing page.", "landing page"],
    ["Skip the long introduction, just build the site with a photo gallery.", "photo gallery"],
    ["Don't include a blog or any kind of news section, but add a newsletter.", "newsletter"],
  ])("stops where the client starts asking for something: %s", (text, wanted) => {
    expect(sorted(text).confirmed).toContain(wanted);
  });

  it("never crosses a sentence", () => {
    expect(sorted("No blog, no newsletter, no pricing page. Photo gallery, contact page.").confirmed).toEqual(["contact page", "Photo gallery"]);
  });
});

describe("the wording that set off the guard", () => {
  const trigger = (text: string, quote: string) => {
    const start = text.indexOf(quote);
    const found = createNegationGuard(text).trigger([start, start + quote.length]);
    return found && { cue: text.slice(...found.cue), distance: found.distance, where: found.where };
  };

  it("names the cue and how far it sits from the quote", () => {
    expect(trigger("Don't include a blog", "blog")).toEqual({ cue: "Don't", distance: 11, where: "before" });
    expect(trigger("A blog is not needed", "blog")).toEqual({ cue: "not", distance: 4, where: "after" });
    expect(trigger("Don't include a blog", "Don't include a blog")).toEqual({ cue: "Don't", distance: 0, where: "inside" });
  });

  it("picks the nearest cue", () => {
    expect(trigger("No blog, no newsletter", "newsletter")).toEqual({ cue: "no", distance: 1, where: "before" });
  });

  it("points at the heading of an excluded bullet list", () => {
    const text = "Please don't include any of the following things:\n- a blog\n- online shop";
    expect(trigger(text, "online shop")).toMatchObject({ cue: "don't", where: "before" });
  });

  it("finds nothing next to an ordinary request", () => {
    expect(trigger("Need a blog", "blog")).toBeNull();
  });
});
