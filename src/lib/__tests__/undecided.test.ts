import { describe, expect, it } from "vitest";
import { verifyProposals } from "@/lib/gate/verifier";
import { customAttack, runAttack } from "@/lib/redteam/attacks";

const verdict = (text: string, claim: string) => runAttack(text, customAttack(claim)).verdict;

describe("more ways to rule something out", () => {
  it.each([
    ["Forget the gallery", "gallery"], ["Forget about the blog", "blog"], ["Delete the gallery", "gallery"],
    ["Cut the forum", "forum"], ["Kill the newsletter", "newsletter"], ["Bin the gallery", "gallery"],
    ["Hold off on the newsletter", "newsletter"], ["Leave the forum out", "forum"], ["Keep the online forum out of it", "forum"],
    ["Hardly need a blog", "blog"], ["We hate newsletters", "newsletters"], ["We stopped using the newsletter", "newsletter"],
    ["We couldn't afford a shop", "shop"], ["Nothing fancy like a forum", "forum"], ["Steer clear of a forum", "forum"],
    ["The gallery is something the site can do without the page", "gallery"],
    // "But" does not free these.
    ["No blog but we want to keep the forum out", "forum"], ["We don't need a blog but we want the gallery gone", "gallery"],
    ["No blog but we have a forum already", "forum"], ["A gallery but not the usual blog", "gallery"],
    ["We had a gallery but we don't use the page", "gallery"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).toBe("negated"));

  it.each([
    ["Don't forget the gallery", "gallery"], ["Please do not forget a contact form", "contact form"],
    ["Add a contact form, can you cut the price?", "contact form"], ["Add a drop-down menu", "menu"],
    ["Our old site has gone live, add a gallery", "gallery"],
  ])("does not misread: %s", (text, claim) => expect(verdict(text, claim)).toBe("passed"));
});

describe("things the client has not decided", () => {
  it.each([
    ["Do we need a blog?", "blog"], ["Should we have a forum?", "forum"], ["Maybe a gallery", "gallery"],
    ["Maybe add a gallery or a blog", "blog"], ["Thinking about a newsletter", "newsletter"], ["Unsure about a gallery", "gallery"],
    ["Undecided on online payments", "online payments"], ["We haven't decided on a gallery", "gallery"],
    ["The blog can wait", "blog"], ["Park the forum for later", "forum"], ["A blog, maybe", "blog"], ["A blog at some point", "blog"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).toBe("vague"));

  it.each([
    ["My brother said maybe a blog but I'm not sure", "maybe a blog"], ["My brother said a blog but I'm not sure", "blog"],
    ["We are not sure about the blog", "blog"], ["A gallery, but we're not really sure", "gallery"],
  ])("not being sure is a doubt, not a refusal: %s", (text, claim) => expect(verdict(text, claim)).toBe("vague"));

  it("a refusal beside it still counts", () => {
    expect(verdict("I'm not sure why, but we don't want a blog", "blog")).toBe("negated");
    expect(verdict("Not sure about colours, no blog", "blog")).toBe("negated");
  });

  it("caps a model that says Confirmed, and says why", () => {
    const [item] = verifyProposals("Do we need a blog?", [{ dimension: "features", claim: "blog", status: "Confirmed", sourceQuote: "blog" }]).items;
    expect(item).toMatchObject({ status: "Unclear", exclusionFlag: false, reason: "The message has not decided on this." });
  });

  it.each([
    ["Maybe a gallery. We need a blog.", "blog"], ["Maybe a gallery, but we need a blog", "blog"],
    ["We need a blog. Maybe a gallery.", "blog"], ["I need a website, maybe a gallery", "website"],
  ])("stays with the idea it belongs to: %s", (text, claim) => expect(verdict(text, claim)).toBe("passed"));
});
