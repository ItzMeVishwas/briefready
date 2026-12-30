import { describe, expect, it } from "vitest";
import { clientQuestions } from "@/lib/composer/asked";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import messages from "./fixtures/real-messages.json";

/**
 * Thirty-nine everyday requests, made up for this test, with the quotes the live model picked from them on 30 December 2026.
 * Every quote is passed in as Confirmed, the most a careless model could claim.
 */
type Name = keyof typeof messages;
function read(name: Name) {
  const { text, quotes } = messages[name];
  const proposals = quotes.map(([dimension, sourceQuote]) => ({ dimension, sourceQuote, claim: sourceQuote, status: "Confirmed" }) as Proposal);
  const { items, vagueTerms } = buildReview(text, proposals);
  const find = (words: string) => items.filter((i) => i.sourceQuote?.toLowerCase().includes(words.toLowerCase()));
  const lines = (dimension: string, status = "Confirmed") => items.filter((i) => i.dimension === dimension && i.status === status).map((i) => i.sourceQuote);
  const questions = composeQuestions(items, vagueTerms);
  return { items, find, lines, excluded: items.filter((i) => i.exclusionFlag).map((i) => i.sourceQuote), questions, asked: questions.map((q) => q.text).join("\n"), ids: questions.map((q) => q.id) };
}

describe("a clinic that lists its pages, what it does not need and who signs off", () => {
  const { lines, excluded, asked, ids } = read("long");
  it("confirms the page list", () => expect(lines("deliverables")).toContain("Home, About, Services (6 services), Team, Contact"));
  it("does not ask which pages", () => expect(asked).not.toMatch(/Which pages/));
  it("lists both things it does not need, in full", () => expect(excluded).toEqual(["E-commerce", "Patient login"]));
  it("does not ask whether a plain refusal is in or out", () => expect(asked).not.toMatch(/in or out/));
  it("knows who signs off, and asks what they will check", () => {
    expect(asked).not.toMatch(/who signs it off/);
    expect(asked).toMatch(/"Dr\. Chen signs off on everything"/);
  });
  it("shows the soft date beside the firm one", () => {
    const question = asked.split("\n").find((q) => q.includes("launch date"));
    expect(question).toContain("ideally sooner");
    expect(question).toContain("launch by the end of September");
  });
  it("does not ask for a budget it was given", () => expect(ids).not.toContain("constraints-missing"));
});

describe("a conference with three dates that mean three things", () => {
  const { lines, excluded, find, asked, ids } = read("event");
  it("confirms the launch date", () => expect(lines("timeline")).toContain("go live by 1 May"));
  it("says what the other dates are for", () => {
    expect(lines("timeline").filter((l) => l!.includes("June"))).toEqual(["We're organising a 2-day design conference in Pune on 12-13 June"]);
    expect(lines("timeline")).not.toContain("by April 1");
  });
  it("has nothing left to ask about dates", () => expect(ids.filter((id) => id.startsWith("timeline"))).toEqual([]));
  it("does not read a date into what is left out", () => expect(find("this year").filter((i) => i.dimension === "timeline")).toEqual([]));
  it("keeps both refusals", () => expect(excluded).toEqual(["skip the sponsor page", "live without a newsletter signup"]));
  it("asks for the pages of a website, not of hosting", () => expect(asked).not.toMatch(/Which pages[^\n]*hosting/));
});

describe("a repair job", () => {
  const { lines, excluded, asked, find } = read("bugfix");
  it("says what is slow", () => expect(lines("deliverables")).toContain("Our WordPress site has been super slow since the last update"));
  it("reads a fault as work, not as a refusal", () => expect(lines("deliverables")).toContain("contact form stopped sending emails"));
  it("reads \u201cwe can't move it\u201d as a limit", () => {
    expect(excluded).toEqual([]);
    expect(find("GoDaddy")[0]).toMatchObject({ status: "Confirmed", dimension: "constraints" });
  });
  it("does not ask what people should be able to do on it, or which pages it has", () => expect(asked).not.toMatch(/be able to do|Which pages/));
  it("does not ask how the finish is judged", () => expect(asked).not.toMatch(/finished/));
});

describe("a logo job", () => {
  const { lines, find, asked } = read("logo");
  it("never takes a colour for the finish line", () => {
    expect(lines("done")).toEqual([]);
    expect(find("We like blue")[0]).toMatchObject({ dimension: "constraints", status: "Confirmed" });
  });
  it("treats taste as open", () => expect(find("too corporate")[0]).toMatchObject({ status: "Unclear", exclusionFlag: false }));
  it("says what the week is counted from", () => expect(lines("timeline").join()).toContain("The board meets on March 3rd so we need it a week before that"));
  it("does not ask what people can do on a logo", () => expect(asked).not.toMatch(/be able to do|Which pages/));
  it("asks what the named approver will check", () => expect(asked).toMatch(/"Our CMO Priya will approve the final design"|"CMO Priya will approve the final design"/));
});

describe("an app described by another app", () => {
  const { find, excluded, asked } = read("app");
  it("keeps the capitals of a brand name at the start of a line", () => expect(find("iOS first")[0].label).toBe("iOS first, Android later"));
  it("does not settle for a comparison", () => {
    expect(find("like Uber")).toMatchObject([{ status: "Unclear", exclusionFlag: false }]);
    expect(asked).toMatch(/"like Uber"/);
  });
  it("catches what is out for now", () => expect(excluded).toEqual(["admin panel"]));
  it("does not take missing designs for refused ones", () => expect(find("was hoping you could do those")[0]).toMatchObject({ exclusionFlag: false }));
});

describe("a restaurant in a hurry", () => {
  const { find, asked, excluded, lines } = read("restaurant");
  it("takes \u201cnot like those cheap ones\u201d as a look, not as a budget", () => {
    expect(asked).not.toMatch(/You asked for "cheap"|What budget range/);
    expect(asked).toMatch(/"premium", "not like those cheap ones" and "fast"/);
  });
  it("asks about the look instead of ruling it out", () => {
    expect(excluded).toEqual([]);
    expect(find("premium")[0]).toMatchObject({ status: "Unclear", dimension: "done", exclusionFlag: false });
  });
  it("does not read a fast page as a rushed job", () => expect(find("fast")[0].reason).not.toMatch(/Urgent/));
  it("knows who sends the photos", () => expect(lines("responsibilities").join()).toMatch(/i will send/));
});

describe("jobs without a website", () => {
  it("reads \u201cCan you automate\u201d as the job", () => expect(read("automation").lines("deliverables")).toContain("automate our lead process"));
  it("files a price under limits and does not ask for it again", () => {
    const { lines, ids } = read("video");
    expect(lines("constraints")).toContain("$60 per video");
    expect(lines("responsibilities")).not.toContain("$60 per video");
    expect(ids).not.toContain("constraints-missing");
  });
  it("does not ask what people can do on a video", () => expect(read("video").asked).not.toMatch(/be able to do|Which pages/));
  it("reads who will use it as a fact, not as a refusal", () => {
    const { lines, excluded, find } = read("dash");
    expect(excluded).toEqual([]);
    expect(lines("constraints")).toEqual(expect.arrayContaining(["only 5 people", "all internal", "data is in Postgres"]));
    expect(find("next.js")[0]).toMatchObject({ status: "Unclear" });
  });
});

describe("a client who changed their mind", () => {
  const { find, lines } = read("changed");
  it("never confirms what was dropped", () => {
    for (const dropped of ["blog", "chatbot"]) expect(find(dropped)[0]).toMatchObject({ status: "Unclear", exclusionFlag: true });
  });
  it("keeps what is wanted", () => expect(lines("deliverables")).toEqual(["pricing calculator", "careers page"]));
});

describe("a shop owner who writes the words", () => {
  const { lines, ids } = read("shopify");
  it("counts the promise as an answer to who supplies it", () => {
    expect(lines("responsibilities")).toEqual(["I'll write all the product descriptions myself"]);
    expect(ids).not.toContain("responsibilities-missing");
  });
});

describe("a refusal further along the sentence", () => {
  it("does not spoil a look that is listed before it", () => {
    const { find, excluded } = read("deck");
    expect(excluded).toEqual(["no stock photos"]);
    expect(find("dark theme")[0].status).toBe("Confirmed");
    expect(find("minimal")[0]).toMatchObject({ status: "Unclear", exclusionFlag: false });
  });
  it("stays with its own subject: “size chart not required”", () => {
    const { lines, excluded } = read("ecom");
    expect(lines("features")).toEqual(expect.arrayContaining(["Razorpay integration", "COD option", "invoice generation with GST"]));
    expect(lines("responsibilities")).toEqual(["I'll provide product images"]);
    expect(excluded).toEqual(["size chart"]);
  });
  it("reads “not through a third party” as a way of doing it", () => {
    const { find } = read("ngo");
    expect(find("Donations should go")[0]).toMatchObject({ status: "Confirmed" });
    expect(find("20,000 INR")[0]).toMatchObject({ status: "Unclear", exclusionFlag: false });
  });
  it("is written back in words that fit any refusal", () => {
    expect(read("bot").asked).toMatch(/You wrote "don't want to pay for a server"\. We will plan it that way/);
  });
});

describe("a request in Hinglish", () => {
  const { find, lines } = read("hinglish");
  it("never confirms what the client refuses", () => expect(find("online payment")[0]).toMatchObject({ status: "Unclear", exclusionFlag: true }));
  it("keeps what is wanted", () => expect(lines("features")).toEqual(["membership plans", "trainer profiles"]));
  it("reads “jaldi” as urgent without a date", () => expect(find("jaldi")[0].reason).toMatch(/Urgent, but no date/));
});

describe("dates that are not the launch", () => {
  it("says what the day is, and asks for the launch", () => {
    const { lines, find, ids } = read("wedding");
    expect(lines("timeline")).toEqual(["getting married 14 Feb next year"]);
    expect(find("next year")).toHaveLength(1);
    expect(ids.some((id) => id.startsWith("timeline"))).toBe(true);
  });
  it("does not take a busy colleague for a deadline", () => {
    const { asked, ids } = read("saas");
    expect(asked).not.toMatch(/until the end of Q1/);
    expect(ids).toContain("timeline-missing");
  });
  it("finds a deadline the model passed over", () => expect(read("long2").lines("timeline")).toContain("finished before 15 March"));
  it("does not read “how fast can you do it” as a rush", () => expect(read("bot").find("fast")).toEqual([]));
});

describe("words that need their neighbours", () => {
  it.each([
    ["changeorder", "make them scroll", "the client logos, can you make them scroll"],
    ["changeorder", "something warmer", "change the green to something warmer"],
    ["ngo", "broken on phones", "the old one is broken on phones"],
    ["long2", "Content will be provided", "Content will be provided by the school in Word files"],
  ] as const)("in %s: %s", (name, quote, whole) => expect(read(name).find(quote)[0].sourceQuote).toBe(whole));
  it("does not confirm a product the client turned down", () => expect(read("crm").find("Salesforce")[0].status).toBe("Unclear"));
  it("does not make “easy to update” somebody's job", () => expect(read("long2").find("easy")[0]).toMatchObject({ status: "Unclear", dimension: "constraints" }));
  it("questions “nothing fancy”", () => expect(read("crm").find("Nothing fancy")[0].status).toBe("Unclear"));
});

describe("questions a client would not roll their eyes at", () => {
  it("does not ask for pages that are already listed one by one", () => expect(read("saas").asked).not.toMatch(/Which pages/));
  it("asks what they like about a design they name, not which features to copy", () => {
    expect(read("saas").asked).toMatch(/"like Linear or Stripe"\. What do you like most about that design\?/);
  });
  it("does not question a clear refusal at the end of a sentence", () => expect(read("saas").asked).not.toMatch(/in or out/));
  it.each(["bot", "crm"] as const)("does not ask for photos and a logo for a %s", (name) => expect(read(name).asked).not.toMatch(/photos and logo/));
  it("asks once about a guessed budget", () => {
    const { asked } = read("ngo");
    expect(asked).toMatch(/You mentioned "maybe 20,000 INR"\. Is that the budget we should plan within\?/);
    expect(asked.match(/budget/g)).toHaveLength(1);
  });
  it("asks once when somebody else's price stands beside \u201ccheaper\u201d", () => {
    const { asked } = read("ecom");
    expect(asked).toMatch(/You asked for "cheaper" and mentioned "80k"\. What budget range does that mean\?/);
    expect(asked).not.toMatch(/What exactly/);
  });
  it("writes back \u201csize chart not required\u201d", () => expect(read("ecom").asked).toMatch(/We will leave out "size chart", as you asked/));
  it("asks what to keep from a product they turned down", () => expect(read("crm").asked).toMatch(/too expensive"\. Which parts of it do you still need\?/));
  it("asks who should manage without help", () => expect(read("long2").asked).toMatch(/"easy for our office staff to update"\. Which tasks should people be able to do without help\?/));
  it("does not take the day the photos arrive for the launch", () => {
    const { asked, ids } = read("wedding");
    expect(asked).not.toMatch(/"next week"/);
    expect(ids).toContain("timeline-missing");
    expect(asked).not.toMatch(/"pics"/);
  });
  it("questions \u201ccute\u201d", () => expect(read("wedding").find("cute")[0].status).toBe("Unclear"));
  it("starts a line without \u201cand\u201d", () => expect(read("changeorder").find("make them scroll")[0].sourceQuote).toBe("the client logos, can you make them scroll"));
  it("does not ask who supplies and approves when both are named", () => {
    expect(read("long2").asked).not.toMatch(/supply material|approve the work/);
    expect(read("long2").asked).toMatch(/Who on your side will answer our questions/);
  });
});

describe("work that sounds like a refusal", () => {
  it("reads \u201cremove ums and background noise\u201d as the job", () => {
    const { lines, excluded } = read("podcast");
    expect(excluded).toEqual(["No need for show notes"]);
    expect(lines("features")).toEqual(["Remove ums", "background noise", "add intro music"]);
  });
  it("parts a look from the refusal behind the comma", () => {
    const { find, asked } = read("terse");
    expect(find("classy")[0]).toMatchObject({ sourceQuote: "classy", status: "Unclear", exclusionFlag: false });
    expect(find("scales")[0]).toMatchObject({ exclusionFlag: true });
    expect(asked).not.toMatch(/in or out/);
  });
  it("does not rule out all photos because of the old ones", () => {
    const { lines, asked } = read("charity");
    expect(lines("content")).toEqual(["logo", "photos"]);
    expect(asked).not.toMatch(/in or out/);
  });
  it("writes back \u201cisn't needed\u201d", () => expect(read("api").asked).not.toMatch(/in or out/));
});

describe("doubt", () => {
  it("does not hear a choice in \u201cat either branch\u201d", () => expect(read("physio").find("SMS reminder")[0].status).toBe("Confirmed"));
  it("hears it in \u201cmaybe only orders first\u201d", () => expect(read("tiffin").find("maybe only")[0].status).toBe("Unclear"));
  it("is asked about once", () => expect(read("ca").asked).not.toMatch(/"upload documents securely"/));
  it("takes \u201cbudget flexible\u201d as money, not as scope", () => {
    expect(read("ca").asked).not.toMatch(/What should we leave out/);
    expect(read("ca").asked.match(/budget range/g)).toHaveLength(1);
  });
});

describe("jobs that are not a website", () => {
  it("does not ask for the pages, photos or logo of a connection between two systems", () => {
    expect(read("api").asked).not.toMatch(/Which pages|photos and logo/);
  });
  it("asks what a logo should say, not for logo files", () => {
    expect(read("terse").asked).toMatch(/What exact wording should go on it/);
    expect(read("terse").asked).not.toMatch(/logo files/);
  });
  it("counts a donate button and a form as features of the site", () => {
    const { lines, asked } = read("charity");
    expect(lines("deliverables")).toEqual(["5 pages"]);
    expect(lines("features")).toEqual(["donate button", "volunteer sign up form"]);
    expect(asked).not.toMatch(/be able to do/);
  });
  it("answers \u201cpls share portfolio and price\u201d instead of reviewing it", () => {
    expect(read("ca").find("share portfolio")).toEqual([]);
    expect(clientQuestions(messages.ca.text).map((q) => messages.ca.text.slice(...q.span))).toEqual(["pls share portfolio and price"]);
  });
});

describe("wishes nobody can measure", () => {
  it("does not promise \u201ceasy to run\u201d", () => {
    expect(read("bakery").find("easy to run")[0].status).toBe("Unclear");
    expect(read("bakery").asked).toMatch(/"easy to run"\. Which tasks should people be able to do without help\?/);
  });
  it("does not promise good SEO", () => {
    expect(read("realestate").find("seo should be good")[0].status).toBe("Unclear");
    expect(read("realestate").asked).toMatch(/"seo should be good"\. How will you measure that\?/);
  });
  it("sees a comparison with a name in small letters", () => expect(read("realestate").asked).toMatch(/You want something "like magicbricks"/));
  it("takes \u201ctimeline is flexible\u201d as a date, not as scope", () => {
    const { asked } = read("brand");
    expect(asked).not.toMatch(/What should we leave out/);
    expect(asked).toMatch(/"Timeline is flexible"\. What exact launch date/);
  });
});

describe("taste, dislikes and permission", () => {
  it("keeps the look that is wanted beside the one that is not", () => {
    const { find, excluded, asked } = read("brand");
    expect(find("calm and natural")[0]).toMatchObject({ status: "Unclear", exclusionFlag: false });
    expect(excluded).toEqual(["hate pink", "not clinical"]);
    expect(asked).not.toMatch(/in or out/);
  });
  it("does not question \u201cyou don't need to touch the images\u201d", () => expect(read("migrate").asked).not.toMatch(/in or out/));
  it("quotes both people who approve", () => {
    expect(read("brand").lines("responsibilities")).toEqual(["My co-founder and I both need to approve"]);
  });
  it("says what happens at the end of May", () => expect(read("brand").lines("timeline")).toEqual(["the products arrive from the factory at the end of May"]));
  it("does not ask for photos and a logo to stop a crash", () => expect(read("gym").asked).not.toMatch(/photos and logo/));
});

describe("what the samples leave out", () => {
  it.each([
    ["case-1", ["features", "content", "responsibilities", "constraints", "done"]],
    ["case-2", ["content", "responsibilities"]],
    ["case-3", ["responsibilities", "constraints"]],
  ])("%s is missing %j", (id, missing) => {
    const { text } = SAMPLES.find((s) => s.id === id)!;
    expect(buildReview(text, rulesOnly(text)).items.filter((i) => i.status === "Missing").map((i) => i.dimension)).toEqual(missing);
  });
});
