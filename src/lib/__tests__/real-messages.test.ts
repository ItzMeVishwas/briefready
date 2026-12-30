import { describe, expect, it } from "vitest";
import { composeQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import type { Proposal } from "@/lib/schema";
import messages from "./fixtures/real-messages.json";

/**
 * Twelve everyday requests, made up for this test, with the quotes gpt-oss-120b picked from them on 30 December 2026.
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
