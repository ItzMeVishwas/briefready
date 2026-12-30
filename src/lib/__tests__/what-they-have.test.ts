import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { NOT_YET } from "@/lib/gate/verifier";
import { buildReview } from "@/lib/review";
import type { DimensionId } from "@/lib/dimensions";
import type { Proposal } from "@/lib/schema";
import { gateTrace } from "@/lib/workspace/trace";
import { choicesFor, openPoints } from "@/lib/workspace/walkthrough";
import { reviewedState } from "./helpers";

/** Faults found on 31 December 2026 by reviewing everyday messages with the built-in rules alone. */
const claim = (dimension: DimensionId, sourceQuote: string): Proposal => ({ dimension, claim: sourceQuote, status: "Confirmed", sourceQuote });
function review(text: string, claims: Proposal[] = rulesOnly(text)) {
  const { items, vagueTerms } = buildReview(text, claims);
  return {
    items,
    find: (words: string) => items.find((i) => i.sourceQuote?.toLowerCase().includes(words.toLowerCase())),
    refused: items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote),
    asked: composeQuestions(items, vagueTerms).map((q) => q.text).join("\n"),
  };
}

describe("something the client does not have yet is a gap, not a refusal", () => {
  it.each([
    ["We already have a logo and brand colours, but no photos.", "photos"],
    ["We have a logo but no photos yet.", "photos"],
    ["We\u2019ve got the text ready, but no good images.", "images"],
    ["We have no photos.", "photos"],
    ["I still have no logo.", "logo"],
    ["We don't have photos yet.", "photos"],
    ["We don\u2019t have any product photos.", "product photos"],
    ["I do not have a logo.", "logo"],
    ["No photos yet, we need help with that.", "photos"],
    ["The logo is ready, photos are not.", "photos"],
    ["Our photos aren't ready yet.", "photos"],
    ["Logo hai, photos nahi hai.", "photos"],
  ])("%s", (text, thing) => {
    const item = review(text, [claim("content", thing)]).find(thing)!;
    expect(item.status).toBe("Unclear");
    expect(item.exclusionFlag).toBe(false);
    expect(item.reason).toBe(NOT_YET);
  });

  it.each([
    ["We already have a logo and brand colours, but no photos.", "logo"],
    ["The logo is ready, photos are not.", "logo"],
    ["Logo hai, photos nahi hai.", "Logo"],
  ])("leaves what they do have alone: %s", (text, thing) => {
    const item = review(text, [claim("content", thing)]).find(thing)!;
    expect([item.status, item.exclusionFlag]).toEqual(["Confirmed", false]);
  });

  it.each(["I don't have a website. Can you build one?", "We have no website.", "We don\u2019t have an app."])("does not strike out the thing they are missing: %s", (text) => {
    const { refused, asked } = review(text);
    expect(refused).toEqual([]);
    expect(asked).toMatch(/Do you want "(?:website|app)" in this project\?/);
  });

  it("asks who will make it, and not whether it is in or out", () => {
    const { asked, refused } = review("We need a website. We already have a logo and brand colours, but no photos.");
    expect(refused).toEqual([]);
    expect(asked).toContain('You do not have "photos" yet. Who will make or supply this?');
    expect(asked).not.toContain("in or out");
  });

  it.each([
    ["No stock photos.", "stock photos"],
    ["We have a booking form but no blog.", "blog"],
    ["We want a gallery but no photos of staff.", "photos of staff"],
    ["Please don't use our photos.", "photos"],
    ["We don't have time for a blog.", "blog"],
    ["We don't have the budget for a forum.", "forum"],
    ["We have no interest in a newsletter.", "newsletter"],
    ["We have no need for a blog.", "blog"],
    ["We have a site, please add no photos.", "photos"],
    ["We don't have to include a map.", "map"],
    ["The new site should have no blog.", "blog"],
    ["Online payment nahi chahiye.", "Online payment"],
  ])("a refusal stays a refusal: %s", (text, thing) => {
    const item = review(text, [claim("features", thing)]).find(thing)!;
    expect([item.status, item.exclusionFlag]).toEqual(["Unclear", true]);
  });
});

describe("the word that says something is missing still guards the rest of the sentence", () => {
  it.each([
    ["I don't have a logo or photos.", "photos"],
    ["I don't have a logo, photos or text.", "photos"],
    ["I don't have a logo, photos or text.", "text"],
    ["We have no logo and no photos.", "photos"],
    ["We have no logo, no brand colours and no photos.", "photos"],
    ["We have a site but no photos or videos.", "videos"],
    ["I have no logo no photos nothing, just need a website", "photos"],
    ["Don't have a logo. Need one.", "logo"],
    ["hey! dont have photos, can u help", "photos"],
    ["We do not have photos of the food, can you take them?", "photos"],
    ["We have no good photos of our team.", "photos"],
  ])("everything in the list is missing: %s (%s)", (text, thing) =>
    expect(review(text, [claim("content", thing)]).find(thing)).toMatchObject({ status: "Unclear", exclusionFlag: false, reason: NOT_YET }));

  it.each([
    ["We have no photos, blog or shop.", "blog"],
    ["We have no photos, blog or shop.", "shop"],
    ["I don't have a logo or a blog.", "blog"],
    ["I don't have photos and don't want a gallery.", "gallery"],
  ])("nothing after it is confirmed by accident: %s (%s)", (text, thing) =>
    expect(review(text, [claim("features", thing)]).find(thing)!.status).toBe("Unclear"));

  it.each(["We have a website. Need a logo.", "I have an old website but it is slow. Need a logo.", "We currently have an app."])("what they already have is no order: %s", (text) => {
    const site = review(text, [claim("deliverables", /app/.test(text) ? "app" : "website")]).find(/app/.test(text) ? "app" : "website")!;
    expect([site.status, site.exclusionFlag]).toEqual(["Unclear", false]);
  });
  it.each(["We have a website to build.", "We have an app that needs fixing.", "We have a website but need it redesigned.", "We need to have a website.", "I want to have an app.", "Can we have a website?", "could we have an app", "When can we have a website."])("unless they ask for work on it: %s", (text) =>
    expect(review(text, [claim("deliverables", /app/.test(text) ? "app" : "website")]).find(/app/.test(text) ? "app" : "website")!.status).toBe("Confirmed"));

  it("does not stop a new request in the same sentence", () => {
    expect(review("We have no photos, but please add a gallery.", [claim("features", "gallery")]).find("gallery")).toMatchObject({ status: "Confirmed" });
    expect(review("I don't have a logo and photos are coming on Friday.", [claim("content", "logo")]).find("logo")?.reason).toBe(NOT_YET);
  });

  it.each([
    ["We have an Android app but no iPhone app. We want one for iPhone.", []],
    ["We have a website but it has no booking form. Please add one.", []],
    ["Our site has no booking form, please add one.", []],
    ["The new site should have no booking form.", ["booking form"]],
  ])("what a site lacks today is not refused: %s", (text, refused) => expect(review(text).refused).toEqual(refused));
});

describe("material they do have is settled", () => {
  it.each([
    ["Need a website. We already have a logo and brand colours, but no photos.", "logo"],
    ["Need a website. We have a logo.", "logo"],
    ["Need a website. The logo is ready.", "logo"],
  ])("%s", (text, thing) => {
    const { find, asked } = review(text);
    expect(find(thing)).toMatchObject({ dimension: "content", status: "Confirmed" });
    expect(asked).not.toContain(`"${thing}"`);
  });
  it("whichever part of the brief a model puts it in", () =>
    expect(review("Need a website. We already have a logo.", [claim("deliverables", "logo")]).find("logo")).toMatchObject({ dimension: "content", status: "Confirmed" }));
  it("still doubts something they only might have", () =>
    expect(review("Need a website. We have a logo, maybe.", [claim("deliverables", "logo")]).find("logo")?.status).toBe("Unclear"));
});

describe("how a gap is explained", () => {
  const text = "Need a website. We have a logo but no photos.";
  const claims = [claim("deliverables", "website"), claim("content", "photos")];
  it("says that the client does not have it, and never that the AI was unsure", () => {
    const { steps, checks } = gateTrace(text, { ...review(text, claims).find("photos")!, byUser: false }, [])!;
    expect(steps.at(-1)).toBe("Supplied: not yet");
    expect(checks.map((c) => c.text)).toEqual(["Found at characters 39 to 44.", "Nothing rules it out.", "No vague words.", "The client does not have it yet."]);
  });
  it("asks who will supply it when the open points are settled one by one", () => {
    const point = openPoints(reviewedState(text, claims)).find((p) => p.quote === "photos")!;
    expect(point).toMatchObject({ kind: "unclear", lacking: true, why: NOT_YET });
    expect(choicesFor(point).map((c) => c.label)).toEqual(["Ask the client", "I know the answer"]);
  });
});

describe("a refusal in plain words is a decision", () => {
  it.each([
    ["Need a website. Please do not include online payments.", "online payments"],
    ["Need a website. Don't add a blog.", "blog"],
    ["Need a website. Please leave out the newsletter.", "newsletter"],
    ["Need a website. Skip the blog.", "blog"],
    ["Need a website. Exclude hosting.", "hosting"],
  ])("%s", (text, thing) => {
    const { find, asked } = review(text);
    expect(find(thing)).toMatchObject({ status: "Unclear", exclusionFlag: true });
    expect(asked).toContain(`We will leave out "${thing}", as you asked. Is that right?`);
    expect(asked).not.toContain("in or out");
  });
  it.each(["Need a website. Don't add the photos from our old site.", "Need a website. Don't include a blog if it costs more."])("asks when it comes with a condition: %s", (text) =>
    expect(review(text).asked).not.toContain("as you asked"));
});

describe("a budget without a currency", () => {
  it.each([
    ["Budget 40k", "Budget 40k"],
    ["Budget: 50000", "Budget: 50000"],
    ["My budget is 1500.", "budget is 1500"],
    ["Need a logo, budget around 2k", "budget around 2k"],
    ["Budget 40k-50k max", "Budget 40k-50k max"],
    ["The budget is between 1,000 and 1,500", "budget is between 1,000 and 1,500"],
    ["We have a 40k budget for this", "40k budget"],
    ["budget 2 lakhs", "budget 2 lakhs"],
    ["Budget 40k-50k INR", "40k-50k INR"],
    ["Budget is 1,000 to 1,500 dollars", "1,000 to 1,500 dollars"],
    ["budget 40k and 5 pages", "budget 40k"],
  ])("%s", (text, quote) => {
    const { find, asked } = review(text);
    expect(find(quote)).toMatchObject({ dimension: "constraints", status: "Confirmed", sourceQuote: quote });
    expect(asked).not.toContain("What budget range");
  });

  it.each(["Budget is Rs 80,000", "The budget is $1,200"])("keeps the shorter quote when there is a currency: %s", (text) => {
    expect(review(text).items.filter((i) => i.dimension === "constraints").map((i) => i.sourceQuote)).toEqual([text.match(/(?:Rs |\$).*/)![0]]);
  });

  it.each(["Budget 2027 is not decided", "Budget to be discussed on the 14th", "The budget is 3 weeks of work", "Budget was 3000 last year", "Budget 300 words per page", "Our budget 500 customers use"])("is not read into: %s", (text) => {
    expect(review(text).items.filter((i) => i.dimension === "constraints" && i.status === "Confirmed")).toEqual([]);
  });
  it("is added when a model passes over it", () => expect(review("Need a website for my gym. Budget 40k", [claim("deliverables", "website")]).find("Budget 40k")?.status).toBe("Confirmed"));
});

describe("what the built-in rules find on their own", () => {
  it.each([
    ["Need an app. It should work on iPhone and Android.", "iPhone and Android", "constraints"],
    ["Need an app. iOS first.", "iOS first", "constraints"],
    ["Need an app, iOS first, Android later.", "iOS first, Android later", "constraints"],
    ["We need a pricing page, a team page and a careers page.", "careers page", "deliverables"],
    ["We need a pricing page, a team page and a careers page.", "team page", "deliverables"],
    ["Membership page aur trainer profiles.", "Membership page", "deliverables"],
    ["Membership page aur trainer profiles.", "trainer profiles", "features"],
    ["Patients should book online and get a reminder by SMS.", "book online", "features"],
    ["Patients should book online and get a reminder by SMS.", "reminder by SMS", "features"],
    ["Patients must be able to book an appointment online and get a WhatsApp reminder.", "book an appointment online", "features"],
    ["Patients must be able to book an appointment online and get a WhatsApp reminder.", "WhatsApp reminder", "features"],
    ["Customers can order ahead.", "order ahead", "features"],
  ])("%s \u2192 %s", (text, quote, dimension) => expect(review(text).find(quote)).toMatchObject({ dimension, status: "Confirmed" }));

  it.each([
    ["People can't book online today.", "book online"],
    ["Our windows need cleaning.", "windows"],
    ["Send me the page.", "page"],
    ["This page is slow.", "page"],
  ])("finds nothing in: %s", (text, words) => expect(review(text).find(words)?.status).not.toBe("Confirmed"));

  it("adds no refusal to a review by a model for what people cannot do today", () => {
    expect(review("Need a site. Right now clients can't book online.", [claim("deliverables", "site")]).refused).toEqual([]);
  });
});
