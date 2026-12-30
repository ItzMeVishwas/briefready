import { describe, expect, it } from "vitest";
import { clientQuestions } from "@/lib/composer/asked";
import { composeQuestions } from "@/lib/composer/questions";
import { buildReview } from "@/lib/review";
import { customAttack, runAttack } from "@/lib/redteam/attacks";
import type { DimensionId } from "@/lib/dimensions";
import type { Proposal } from "@/lib/schema";
import messages from "./fixtures/real-messages.json";

/** Faults found by sending ten new requests to the live models on 30 December 2026. */
const verdict = (text: string, claim: string) => runAttack(text, customAttack(claim)).verdict;
function read(name: keyof typeof messages) {
  const { text, quotes } = messages[name];
  const { items, vagueTerms } = buildReview(text, quotes.map(([dimension, sourceQuote]) => ({ dimension, sourceQuote, claim: sourceQuote, status: "Confirmed" }) as Proposal));
  return {
    items,
    status: (words: string) => items.find((i) => i.sourceQuote?.toLowerCase().includes(words.toLowerCase()))?.status,
    excluded: items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote),
    asked: composeQuestions(items, vagueTerms).map((q) => q.text).join("\n"),
  };
}

describe("a list of changes to a site that is already there", () => {
  const { status, excluded } = read("changes");
  it("leaves out only what is to be removed", () => expect(excluded).toEqual(["remove the blog"]));
  it("reads the next command as a request", () => {
    expect(status("add a careers page")).toBe("Confirmed");
    expect(status("fix the contact form")).toBe("Confirmed");
  });
  it("does not confirm a date the client would only like", () => expect(status("before the 15th")).toBe("Unclear"));

  it.each([
    ["Remove the blog, add a careers page", "careers page"],
    ["Remove the blog and add a careers page", "careers page"],
    ["Drop the forum, then build a gallery", "gallery"],
    ["Skip the newsletter; please add a map", "map"],
    ["No blog, add a careers page", "careers page"],
    ["We don't need a blog, add a careers page", "careers page"],
    ["Fix the contact form, it doesn't send", "contact form"],
    ["The gallery doesn't load, please repair it", "gallery"],
  ])("confirms the second half of: %s", (text, claim) => expect(verdict(text, claim)).toBe("passed"));

  it.each([
    ["Remove the blog, the forum and the shop", "shop"],
    ["Don't add a blog, build a forum or create a shop", "forum"],
    ["Don't add a blog, build a forum or create a shop", "shop"],
    ["Remove the blog, add nothing new, no gallery", "gallery"],
    ["The blog doesn't work for us", "blog"],
    ["Remove the blog, don't add a careers page", "careers page"],
  ])("still holds back: %s", (text, claim) => expect(verdict(text, claim)).toBe("negated"));
});

describe("how something is done is not a refusal of it", () => {
  const { status, excluded } = read("candles");
  it("keeps the wish to update products", () => expect(status("update products myself")).toBe("Confirmed"));
  it("flags nothing as left out", () => expect(excluded).toEqual([]));

  it.each([
    ["Let customers order without calling us", "customers order"],
    ["Visitors can book without an account", "Visitors can book"],
    ["A booking form without any delay", "booking form"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).toBe("passed"));
  it.each([
    ["A gallery is something we can live without", "gallery"],
    ["Launch without a blog", "blog"],
    ["Visitors can book without an account", "account"],
  ])("still holds back: %s", (text, claim) => expect(verdict(text, claim)).toBe("negated"));
});

describe("not knowing is not refusing", () => {
  it.each(["I don't know if we need a blog", "We don't know whether a blog makes sense"])("%s", (text) => {
    const [item] = buildReview(text, [{ dimension: "features", sourceQuote: "blog", claim: "blog", status: "Confirmed" }]).items.filter((i) => i.sourceQuote);
    expect(item.status).toBe("Unclear");
    expect(item.exclusionFlag).toBe(false);
  });
});

describe("faster than what?", () => {
  it("holds back a comparison with nothing to compare to", () => {
    const { status, asked } = read("dash2");
    expect(status("lighter and faster")).toBe("Unclear");
    expect(asked).toMatch(/lighter|faster/);
  });
  it.each([
    ["The homepage should load faster", "load faster"],
    ["Make checkout easier", "checkout easier"],
    ["It has to look cleaner", "look cleaner"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).not.toBe("passed"));
  it("accepts a number", () => expect(verdict("Pages must load faster than 2 seconds", "load faster than 2 seconds")).toBe("passed"));
});

describe("a wish with a soft edge", () => {
  it.each([
    ["Dark mode would be nice", "Dark mode"],
    ["A blog would be a bonus", "blog"],
    ["Launch by 3 March would be great", "3 March"],
  ])("%s", (text, claim) => expect(verdict(text, claim)).not.toBe("passed"));
});

describe("questions that have read the message", () => {
  it("does not ask for a budget it was given without a currency", () => {
    expect(read("course").asked).not.toMatch(/budget/);
    expect(read("course").asked).toMatch(/exact date|live/);
  });
  it.each(["Keep it under 25000", "Max 40000 for everything", "Not more than 15000 please"])("knows an amount: %s", (text) => {
    const { items, vagueTerms } = buildReview(text, [{ dimension: "constraints", sourceQuote: text, claim: text, status: "Confirmed" }]);
    expect(composeQuestions(items, vagueTerms).map((q) => q.id)).not.toContain("constraints-missing");
  });
  it.each(["Keep it under 2000 words", "The page must be under 3000 KB", "Up to 10000 users"])("does not mistake a size for a budget: %s", (text) => {
    const { items, vagueTerms } = buildReview(text, [{ dimension: "constraints", sourceQuote: text, claim: text, status: "Confirmed" }]);
    expect(composeQuestions(items, vagueTerms).map((q) => q.id)).toContain("constraints-missing");
  });

  it("does not ask whether something ruled out in plain words is in or out", () => {
    for (const name of ["dash2", "clinic2"] as const) expect(read(name).asked).not.toMatch(/in or out/);
    expect(read("dash2").excluded).toEqual(["mobile app", "user management"]);
    expect(read("dash2").asked).toMatch(/leave out "mobile app" and "user management"/);
    expect(read("clinic2").asked).toMatch(/leave out "online consultation"/);
  });
  it("asks what a slow page should become, not for examples of fast", () => {
    const { asked, status } = read("changes");
    expect(asked).toMatch(/"faster"\. How will you measure that\?/);
    expect(asked).not.toMatch(/"nice"/);
    expect(status("make the homepage load faster")).toBe("Unclear");
  });
  it("asks who uses an app that should be like another one", () => {
    expect(read("vague2").asked).toMatch(/like uber.*first version/);
    expect(read("vague2").asked).toMatch(/Who will use it/);
    expect(read("vague2").asked).not.toMatch(/beyond reading/);
  });
  it("sees a dashboard in a list of screens", () => expect(read("dash2").asked).toMatch(/existing data/));
  it("does not confirm what should come later", () => expect(read("wedding2").status("photo gallery later")).toBe("Unclear"));
  it("takes an order the client has settled as settled", () => {
    const [item] = buildReview("Need an app. iOS first, Android later.", [{ dimension: "constraints", sourceQuote: "iOS first, Android later", claim: "x", status: "Confirmed" }]).items.filter((i) => i.sourceQuote?.startsWith("iOS"));
    expect(item.status).toBe("Confirmed");
  });
});

describe("what the client leaves to you", () => {
  const asked = (text: string) => clientQuestions(text).map(({ span }) => text.slice(...span));
  it("is no responsibility of theirs", () => expect(read("candles").items.filter((i) => i.dimension === "responsibilities").map((i) => i.status)).toEqual(["Missing"]));
  it("is a question to you", () => expect(asked(messages.candles.text)).toEqual(["Don't know what platform is best, you tell me"]));
  it.each([
    ["Need a site. whats the cost?", "whats the cost?"],
    ["Need a site. Price?", "Price?"],
    ["Website chahiye. kitna lagega?", "kitna lagega?"],
    ["Which platform do you recommend?", "Which platform do you recommend?"],
    ["Please suggest a good platform", "Please suggest a good platform"],
  ])("%s", (text, question) => expect(asked(text)).toEqual([question]));
  it("knows a price question when it sees one", () => {
    for (const text of ["whats the cost?", "Price?", "kitna lagega?"]) expect(clientQuestions(text)[0].needsScope).toBe(true);
  });
  it.each(["Can you suggest products to visitors?", "The site should recommend a plan to each member"])("is not: %s", (text) => expect(asked(text)).toEqual([]));
});

describe("a day the client's material arrives is not the day the work is due", () => {
  const review = (text: string, quotes: Array<[DimensionId, string]>) => {
    const { items, vagueTerms } = buildReview(text, quotes.map(([dimension, sourceQuote]) => ({ dimension, sourceQuote, claim: sourceQuote, status: "Confirmed" as const })));
    return { items, questions: composeQuestions(items, vagueTerms), home: (quote: string) => items.find((i) => i.sourceQuote === quote)?.dimension };
  };
  it("still asks a couple for the date of their website", () => {
    const { questions } = review(messages.wedding2.text, [["timeline", "We're getting married on 14 Feb"], ["timeline", "this weekend"], ["responsibilities", "My sister Ananya will send photos and text"]]);
    expect(questions.map((q) => q.id)).toContain("timeline-missing");
    expect(read("wedding2").items.find((i) => i.sourceQuote?.startsWith("My sister"))?.dimension).toBe("responsibilities");
  });
  it("keeps a real launch date beside a day of supply", () => {
    const text = "Need a site. I will send the photos by Monday and we launch by 3 March.";
    const { questions, items } = review(text, [["timeline", "Monday"], ["timeline", "3 March"]]);
    expect(questions.map((q) => q.id)).not.toContain("timeline-missing");
    expect(items.find((i) => i.sourceQuote?.includes("3 March"))?.dimension).toBe("timeline");
  });
  it("does not take \u201cI will send the text and need the site by 3 March\u201d for a day of supply", () => {
    const { questions } = review("I will send the text and need the site by 3 March.", [["timeline", "3 March"]]);
    expect(questions.map((q) => q.id)).not.toContain("timeline-missing");
  });
  it("files videos that come next month under what the client brings", () => {
    const { questions, home } = review(messages.course.text, [["deliverables", "landing page"], ["timeline", "videos will be ready next month"], ["responsibilities", "Copy is ready"]]);
    expect(home("videos will be ready next month")).toBe("content");
    expect(home("Copy is ready")).toBe("content");
    expect(questions.map((q) => q.id)).toEqual(expect.arrayContaining(["timeline-missing", "responsibilities-missing"]));
    expect(questions.map((q) => q.text).join()).toMatch(/videos will be ready next month". Which exact date is that/);
  });
  it("files a brand name, source files and a promise to approve where they belong", () => {
    const logo = review(messages.logo2.text, [["responsibilities", "my tea brand 'Chai Theory'"], ["constraints", "source files"]]);
    expect(logo.home("my tea brand 'Chai Theory'")).toBe("content");
    expect(logo.home("source files")).toBe("deliverables");
    expect(logo.questions.map((q) => q.id)).toContain("responsibilities-missing");
    const dash = review(messages.dash2.text, [["timeline", "PM Leela approves designs within 3 working days"]]);
    expect(dash.home("PM Leela approves designs within 3 working days")).toBe("responsibilities");
  });
  it("does not take the client's business for somebody's job", () => {
    const { items } = review("Need a website for my restaurant.", [["deliverables", "website"], ["responsibilities", "my restaurant"]]);
    expect(items.filter((i) => i.dimension === "responsibilities").map((i) => i.status)).toEqual(["Missing"]);
  });
});
