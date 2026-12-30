import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { withoutModel } from "@/lib/fallback/asks";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import type { DimensionId } from "@/lib/dimensions";
import type { Proposal } from "@/lib/schema";

/** Faults found on 31 December 2026 with eight requests that are not all about websites, read without a model. */
const claim = (dimension: DimensionId, sourceQuote: string): Proposal => ({ dimension, claim: sourceQuote, status: "Confirmed", sourceQuote });
function review(text: string, claims: Proposal[] = withoutModel(text)) {
  const { items, vagueTerms } = buildReview(text, claims);
  return {
    quotes: (dimension: DimensionId) => items.filter((i) => i.dimension === dimension && i.sourceQuote).map((i) => i.sourceQuote),
    find: (words: string) => items.find((i) => i.sourceQuote?.toLowerCase().includes(words.toLowerCase())),
    refused: items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote),
    asked: composeQuestions(items, vagueTerms).map((q) => q.text).join("\n"),
  };
}
const WEBSITE_ONLY = /beyond reading the content|photos and logo files|Which pages should/;

describe("moving from one tool to another", () => {
  const text = "We are moving from Wix to WordPress. Keep all 40 blog posts and the URLs. Budget max 90k, done by end of March.";
  it.each([[withoutModel(text)], [[claim("constraints", "WordPress")]], [[]]])("wants the new one and leaves the old one", (claims) => {
    const { find, refused, asked } = review(text, claims);
    expect(find("WordPress")).toMatchObject({ status: "Confirmed", exclusionFlag: false });
    expect(refused).toEqual(["Wix"]);
    expect(asked).not.toContain("in or out");
  });
  it.each(["We switched from Shopify to WordPress last year.", "Migrate everything from Wix over to Shopify."])("%s", (text) =>
    expect(review(text, [claim("constraints", text.includes("Wix") ? "Shopify" : "WordPress")]).refused).toHaveLength(1));
  it("keeps what comes later in the same sentence", () =>
    expect(review("We want to move our blog from Medium to our own site, around 140 posts, and keep the old links working.", [claim("features", "keep the old links working"), claim("content", "around 140 posts")]).refused).toEqual([]));
  it("still leaves out what they are moving away from", () => expect(review("We are moving away from WordPress.").refused).toEqual(["WordPress"]));
  it("reads the job, its last day and no new blog", () => {
    const { quotes } = review(text);
    expect(quotes("deliverables")).toEqual(["moving from Wix to WordPress"]);
    expect(quotes("timeline")).toEqual(["by end of March"]);
  });
});

describe("a condition is not a refusal", () => {
  it.each([
    ["The bot should hand over to a person when it doesn't know.", "hand over to a person"],
    ["Parents get a text if the child is not at school.", "Parents get a text"],
    ["Show an error message if the card isn\u2019t valid.", "Show an error message"],
    ["It should keep working when there is no internet.", "keep working"],
    ["Send a reminder whenever somebody has not paid.", "Send a reminder"],
    ["Show a message if the postcode isn't in our area.", "Show a message"],
  ])("%s", (text, quote) => expect(review(text, [claim("features", quote)]).find(quote)).toMatchObject({ status: "Confirmed", exclusionFlag: false }));

  it.each([
    ["I would like a gallery if it doesn't cost too much.", "gallery"],
    ["Add a forum if that's not expensive.", "forum"],
    ["A blog if it does not take extra time.", "blog"],
    ["Add a blog if our boss doesn't need it.", "blog"],
    ["Add a blog if the client won't pay for anything fancy.", "blog"],
    ["Add a blog in case my partner isn't sold on online payments.", "blog"],
    ["Add a blog when the boss doesn't care.", "blog"],
    ["Add a blog if the client doesn't want online payments.", "blog"],
    ["We moved from Wix to Shopify but hated Shopify.", "Shopify"],
    ["If the client is a member, don't show the price list.", "price list"],
    ["When it opens we don't want a pop-up.", "pop-up"],
    ["We want a map but not the chat if possible.", "chat"],
  ])("still never confirms: %s", (text, quote) => expect(review(text, [claim("features", quote)]).find(quote)!.status).toBe("Unclear"));
});

describe("a \u201cbut\u201d with its own subject is about something else", () => {
  it.each([
    ["Want people to order cakes online with a date picker, but we can't deliver outside Leeds.", "date picker"],
    ["Want people to order cakes online with a date picker, but we can't deliver outside Leeds.", "order cakes online"],
    ["We need a booking form but we don't want online payments.", "booking form"],
    ["Please add a gallery, but I can't take new photos before May.", "gallery"],
  ])("%s (%s)", (text, quote) => expect(review(text, [claim("features", quote)]).find(quote)).toMatchObject({ status: "Confirmed", exclusionFlag: false }));
  it.each([
    ["A shop would be great but we can't.", "shop"],
    ["A shop would be great but we can't afford it.", "shop"],
    ["I love the forum but we don't have time for it.", "forum"],
    ["A blog sounds nice but I don't think we need one.", "blog"],
    ["We need a booking form but we don't want online payments.", "online payments"],
    ["We had a newsletter but we don't send that anymore.", "newsletter"],
    ["We had a gallery but we never open the page.", "gallery"],
    ["Add a blog but we don't want more work.", "blog"],
    ["Add a blog but our boss won't pay for anything fancy.", "blog"],
    ["My partner wants a blog but we don't have staff for such things.", "blog"],
    ["Add a shop but we don't ship.", "shop"],
  ])("still never confirms: %s (%s)", (text, quote) => expect(review(text, [claim("features", quote)]).find(quote)!.status).toBe("Unclear"));
  it("does not take \u201cwe can't log in anymore\u201d for a refusal", () =>
    expect(review("Need a new site. The old one is on Weebly, we can't log in anymore.", [claim("deliverables", "new site")]).refused).toEqual([]));
  it.each([
    "We need a website. The old website is on Weebly, don't use anything from it.",
    "We need a website. We hate our current website.",
    "We need a website with a map. We can't access the domain at the moment.",
  ])("trouble with the old one does not strike out the new one: %s", (text) =>
    expect(review(text, [claim("deliverables", "website")]).find("website")).toMatchObject({ status: "Confirmed", exclusionFlag: false, span: [10, 17] }));
  it("still strikes out what is refused twice", () => expect(review("No website please. We hate our current website.", [claim("deliverables", "website")]).refused).toEqual(["website"]));
  it("still leaves out a login nobody wants", () => expect(review("Need a site. No log in please.").refused).toEqual(["log in"]));
  it("asks about a voice over they do not have", () => {
    const { refused, asked } = review("We have screen recordings but no voice over.", [claim("features", "voice over")]);
    expect(refused).toEqual([]);
    expect(asked).toContain('Do you want "voice over" in this project?');
  });
});

describe("cheap things are no wish for a low price", () => {
  it.each(["Must work on cheap Android phones and slow internet.", "People use cheap phones here.", "It has to run on cheaper devices."])("%s", (text) => expect(review(text).asked).not.toMatch(/You asked for "cheap/));
  it.each(["Need a cheap website.", "Something cheap please.", "Need an Android app, cheap and fast."])("still asks: %s", (text) => expect(review(text).asked).toMatch(/You asked for "cheap"/));
});

describe("a quote is kept whole", () => {
  it.each([
    ["Looking for a wedding photographer 14 to 16 Nov in Udaipur.", "14 to 16 Nov"],
    ["The fair is 5-7 June 2027.", "The fair is 5-7 June 2027"],
    ["We need it for June 5-7.", "June 5-7"],
  ])("days: %s", (text, quote) => expect(review(text).quotes("timeline")).toEqual([quote]));
  it.each([
    ["Need a shop. We want to launch by the end of September.", "launch by the end of September"],
    ["Need a page, live by end of March.", "live by end of March"],
  ])("what happens on that day: %s", (text, quote) => expect(review(text).quotes("timeline")).toEqual([quote]));
  it("lists a login page once", () => {
    const { quotes } = review("We need a site: home, pricing, about. Also need sign up and login pages.");
    expect([...quotes("deliverables"), ...quotes("features")].filter((q) => /login/i.test(q!))).toHaveLength(1);
  });
  it("does not swallow what comes after a date", () =>
    expect(rulesOnly("Ready by March 5 to 10 people for a test.").filter((p) => p.dimension === "timeline").map((p) => p.sourceQuote)).toEqual(["March 5"]));
  it.each([
    ["Need a video editor. $60 per video.", "$60 per video"],
    ["Need an app. 5,000 rupees a month.", "5,000 rupees a month"],
    ["Need a logo. Rs 500 each.", "Rs 500 each"],
    ["Need a logo for $300 and a flyer.", "$300"],
  ])("prices: %s", (text, quote) => expect(review(text).quotes("constraints")).toEqual([quote]));
});

describe("something they already have is not work to deliver", () => {
  it.each(["I want a chatbot for my website that answers questions.", "Please add a chat button to our website.", "Fix the checkout on our store."])("%s", (text) =>
    expect(review(text).quotes("deliverables")).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(?:website|store)$/)])));
  it.each(["We need a developer for our website.", "We need 5 pages for our new website.", "Build a website for my gym."])("unless the work is about all of it: %s", (text) =>
    expect(review(text).quotes("deliverables").join()).toContain("website"));
  it("does not take posts for a blog", () => expect(review("Keep all 40 blog posts.").quotes("deliverables")).toEqual([]));
});

describe("each trade gets its own questions", () => {
  it.each([
    ["Need packaging labels for 4 products plus an Instagram kit.", "packaging labels", "Where will it be used"],
    ["need someone to edit my youtube videos, 2 per week", "edit my youtube videos", "Which footage, music, logos and text"],
    ["Can you translate our product manual from English to Hindi and Marathi? 48 pages, about 12,000 words.", "translate our product manual from English to Hindi and Marathi", "Who will read it"],
    ["Looking for a wedding photographer. Album of 60 pages.", "wedding photographer", "Which moments, people or products"],
    ["I want a chatbot that answers questions about orders.", "chatbot", "Which existing data, files or accounts"],
    ["Please fix the checkout on our store. It fails for Apple Pay users.", "fix the checkout on our store", "What should work when this is done"],
  ])("%s", (text, thing, question) => {
    const { find, asked } = review(text);
    expect(find(thing)).toMatchObject({ dimension: "deliverables", status: "Confirmed" });
    expect(asked).toContain(question);
    if (thing !== "chatbot") expect(asked).not.toMatch(WEBSITE_ONLY);
  });
  it.each([
    ["Our school needs a system where teachers mark attendance.", "system"],
    ["We want a customer portal that shows open invoices.", "customer portal"],
  ])("knows a tool by its name: %s", (text, thing) => expect(review(text).find(thing)).toMatchObject({ dimension: "deliverables", status: "Confirmed", sourceQuote: thing }));
  it.each([
    ["Our church wants a simple site, events calendar and donations.", "site", null],
    ["Can you make a 60 second promo video for our app?", "60 second promo video", "Where will it be shown"],
    ["I'm writing a cookbook. Need illustrations, about 20.", "illustrations", "do you have any artwork"],
    ["Build me a tracker in Google Sheets for my rental flats.", "tracker", null],
    ["I need a page where people can see my class timetable and pay for a pass.", "page", null],
  ])("knows what is to be made: %s", (text, thing, question) => {
    const { quotes, asked } = review(text);
    expect(quotes("deliverables")).toEqual([thing]);
    expect(asked).not.toContain("Which pages or deliverables do you need?");
    if (question) expect(asked).toContain(question);
  });
  it("reads what people can do there", () =>
    expect(review("I need a page where people can see my class timetable and pay for a pass.").quotes("features")).toEqual(["see my class timetable", "pay for a pass"]));
  it.each([
    ["We need a new logo, the old one looks dated.", "old one"],
    ["Volunteers will update it so it has to be easy.", "easy"],
  ])("makes no feature out of a remark: %s", (text, words) => expect(review(text).quotes("features").join()).not.toContain(words));
  it("sees captions and thumbnails", () => expect(review("Edit my videos. captions + thumbnails.").quotes("features")).toEqual(["captions", "thumbnails"]));
  it("keeps the questions for a website that also needs a logo", () => expect(review("We need 6 pages and a logo.").asked).toMatch(/beyond reading the content/));
});

/** Found by listing everything the gate still confirmed in a sweep of made-up sentences, not only what tonight's rules had changed. */
describe("wording that used to confirm what nobody asked for", () => {
  it.each([
    ["Add a blog but we can't afford more work.", "blog"],
    ["My partner wants a blog but we can't afford to maintain it.", "blog"],
    ["A gallery would be good, but we can't afford to hire a photographer.", "gallery"],
    ["We haven't got a gallery, keep it that way.", "gallery"],
    ["We haven't got a live chat and we are happy with that.", "live chat"],
    ["Our site hasn't got a shop, which is fine.", "shop"],
    ["Switch from Wix to Shopify.", "Wix"],
    ["The old gallery is bad.", "gallery"],
    ["Our current booking form was built by a friend.", "booking form"],
    ["My partner wants a blog but we don't need new pages.", "blog"],
    ["Add a blog but we don't want more pages.", "blog"],
    ["Add a blog but we don't need extra features or pages.", "blog"],
  ])("%s", (text, quote) => expect(review(text, [claim("features", quote)]).find(quote)?.status).not.toBe("Confirmed"));

  it.each([
    ["We need a website but can't afford much.", "website"],
    ["We need a website, we can't afford more than 40k.", "website"],
    ["The shop must be up by Friday, we can't afford to wait.", "shop"],
    ["We need a website soon, we haven't got much time.", "website"],
    ["Switch from Wix to Shopify.", "Shopify"],
    ["The old gallery is bad. We want a new one.", "gallery"],
    ["Our current website is slow and dated. Please redesign it.", "website"],
    ["Our current website is slow and needs a redesign.", "website"],
    ["We want people to order cakes online, but we can't deliver outside Leeds.", "order cakes online"],
    ["We need a gallery, but we don't want a newsletter.", "gallery"],
  ])("still confirms: %s", (text, quote) => expect(review(text, [claim("deliverables", quote)]).find(quote)).toMatchObject({ status: "Confirmed", exclusionFlag: false }));
});

/** A small, fixed part of that sweep. It guards these wordings only: a doubt worded in another way can still slip through. */
describe("a doubt in these everyday wordings never confirms the thing it is about", () => {
  const JOINS = ["but", ", but", "if", "when", "unless", "in case", "once", "until", "because", "since", "although"];
  const PEOPLE = ["we", "our boss", "the client"];
  const DOUBTS = ["don't want", "don't need", "won't need", "won't pay for", "can't afford", "aren't sold on", "don't care about", "never use"];
  const ABOUT = ["it", "that", "one", "anything fancy", "more work", "extra work", "such things", "a blog", "new pages", "more features"];
  it.each(JOINS)("%s", (join) => {
    const confirmed = PEOPLE.flatMap((who) => DOUBTS.flatMap((doubt) => ABOUT.map((what) => `Add a blog${join.startsWith(",") ? "" : " "}${join} ${who} ${doubt} ${what}.`)))
      .filter((text) => review(text, [claim("features", "blog")]).find("blog")?.status === "Confirmed");
    expect(confirmed).toEqual([]);
  });
});
