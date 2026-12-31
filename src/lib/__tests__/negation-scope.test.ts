import { describe, expect, it } from "vitest";
import { checklistItems } from "@/lib/composer/brief";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { runAttack, customAttack } from "@/lib/redteam/attacks";
import { buildReview } from "@/lib/review";

const verdict = (text: string, claim: string) => runAttack(text, customAttack(claim)).verdict;
const read = (text: string) => buildReview(text, rulesOnly(text));
const facts = (text: string) => read(text).items.filter((i) => i.sourceQuote).map((i) => [i.dimension, i.status, i.sourceQuote]);

describe("wording that rules something out", () => {
  it.each([
    ["Remove the old gallery.", "gallery"],
    ["Please get rid of the forum", "forum"],
    ["Take out the newsletter", "newsletter"],
    ["Drop the live chat", "live chat"],
    ["The gallery should be removed", "gallery"],
    ["Not sure if we need a newsletter or a blog.", "blog"],
    ["Not sure whether we want a newsletter or a blog", "newsletter"],
    ["The site shouldn't have a shop or a forum.", "a shop"],
    ["The site should not have a shop or a forum.", "forum"],
    ["We can't offer refunds or online payments.", "refunds"],
    ["We cannot offer online payments.", "online payments"],
    ["There isn't a blog", "blog"],
    ["We wouldn't want a forum", "forum"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).toBe("negated"));

  it.each([
    ["We can't wait to see the gallery", "gallery"],
    ["Add a drop-down menu", "menu"],
    ["Can you drop us a sample of the gallery", "gallery"],
  ])("is not found in: %s", (text, claim) => expect(verdict(text, claim)).toBe("passed"));
});

describe("a heading that leaves out what stands below it", () => {
  it.each(["Out of scope:", "Not included:", "Not needed:", "Excluded:", "Exclusions:", "Exclusion:"])("%s", (heading) => {
    const text = `We need a school site with a photo gallery.\n\n${heading}\n- Mobile app\n- Parent portal`;
    expect([verdict(text, "Mobile app"), verdict(text, "Parent portal"), verdict(text, "photo gallery")]).toEqual(["negated", "negated", "passed"]);
  });

  it("does not take the word for a heading inside a sentence", () => {
    expect(verdict("Our policy page lists exclusions and a contact form.", "contact form")).toBe("passed");
  });
});

describe("a cue with its own object", () => {
  it.each([
    ["I want login and online payments, but not a mobile app.", "online payments", "mobile app"],
    ["I want login and online payments, but not a mobile app.", "login", "mobile app"],
    ["A landing page with a gallery but no newsletter.", "gallery", "newsletter"],
    ["A landing page without a blog", "landing page", "blog"],
    ["No blog, but please add a contact form", "contact form", "blog"],
    ["We don't need a blog but we want a map", "map", "blog"],
  ])("%s", (text, wanted, ruledOut) => {
    expect(verdict(text, wanted)).toBe("passed");
    expect(verdict(text, ruledOut)).toBe("negated");
  });

  // The cue is about what came before it, so the claim must never get through.
  it.each([
    ["I'd like a blog, but not now.", "blog"],
    // A comma is not enough to be sure, so the user is asked.
    ["Need a contact form, no blog please.", "contact form"],
    ["A blog, but no need for it yet", "blog"],
    ["Blog, no.", "blog"],
    ["Blog, no thanks", "blog"],
    ["A blog, not a priority", "blog"],
    ["Gallery and blog, don't need any of that.", "Gallery"],
    ["A blog, not needed on the site", "blog"],
    ["A blog, don't want it on the website", "blog"],
    ["A forum and a blog, not required for the website", "forum"],
    ["A blog, not for this website", "blog"],
    ["A blog is not something the site needs", "blog"],
    ["No blog but maybe a gallery later", "gallery"],
    ["A newsletter, please don't build that page", "newsletter"],
  ])("does not excuse: %s", (text, claim) => expect(verdict(text, claim)).toBe("negated"));
});

describe("facts in the built-in rules", () => {
  it("treats maybe as undecided", () => {
    expect(facts("Need a website, maybe a gallery")).toContainEqual(["features", "Unclear", "gallery"]);
  });
  it.each([
    ["Budget up to 40k INR.", "up to 40k INR"],
    ["We have 800 euros.", "800 euros"],
    ["Between $3,000 and $4,000, please.", "Between $3,000 and $4,000"],
    ["Budget is $4,000, all in", "$4,000"],
  ])("quotes the amount in: %s", (text, quote) => {
    expect(facts(text).filter(([d]) => d === "constraints")).toEqual([["constraints", "Confirmed", quote]]);
  });
  it.each([["Launch at the end of summer", "end of summer"], ["Live maybe 10 May", "maybe 10 May"], ["Ready around 3rd March", "around 3rd March"]])(
    "does not promise the date in: %s", (text, quote) => {
      expect(facts(text).filter(([d]) => d === "timeline")).toEqual([["timeline", "Unclear", quote]]);
    });
});

describe("the checklist", () => {
  it("leaves out what the client will supply", () => {
    const { items } = read("I will send the price list and photos. Need a website and a contact form.");
    expect(checklistItems(items).map((i) => i.label)).toEqual(["Website", "Contact form"]);
  });
  it("keeps content the client asks for", () => {
    expect(checklistItems(read("Need a website with student testimonials").items).map((i) => i.label)).toContain("Student testimonials");
  });
});

it("asks about one excluded thing in the singular", () => {
  const { items, vagueTerms } = read("Need a website. No blog.");
  expect(composeQuestions(items, vagueTerms)[0].text).toBe('Please confirm whether "blog" is in or out of this project.');
});
