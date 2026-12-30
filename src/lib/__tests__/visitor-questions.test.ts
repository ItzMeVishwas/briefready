import { describe, expect, it } from "vitest";
import { askedBack, clientQuestions } from "@/lib/composer/asked";
import { formatQuestions, composeQuestions } from "@/lib/composer/questions";
import { withoutModel } from "@/lib/fallback/asks";
import { buildReview } from "@/lib/review";

/** What the reply to this message would ask, when the built-in rules read it. */
const reply = (text: string) => {
  const { items, vagueTerms } = buildReview(text, withoutModel(text));
  return formatQuestions(composeQuestions(items, vagueTerms), "chat", "concise", []);
};
const theyAsked = (text: string) => clientQuestions(text).map(({ span }) => text.slice(...span));

const claimed = (text: string, quote: string) => buildReview(text, [{ dimension: "features", claim: quote, status: "Confirmed", sourceQuote: quote }]).items.find((i) => i.sourceQuote === quote)!.status;

describe("\u201cidk\u201d is a doubt", () => {
  it.each([
    ["We need a website. my cousin made a logo last yr but idk if its good enough.", "logo"],
    ["We need a website with a booking form, idk if thats possible", "booking form"],
    ["We need a website. idk if we need a blog.", "blog"],
    ["We need a website with a gallery but dunno if it is worth it.", "gallery"],
  ])("%s", (text, quote) => expect(claimed(text, quote)).toBe("Unclear"));
  it("names nothing to build", () => {
    const text = "We need a website with a booking form, idk if thats possible";
    expect(withoutModel(text).map((p) => p.sourceQuote)).not.toContain("idk");
  });
  it.each([
    ["We need a website with a booking form. idk what a domain costs.", "booking form"],
    ["We need a website with a booking form, and idk how to host it.", "booking form"],
  ])("only about what it points at: %s", (text, quote) => expect(claimed(text, quote)).toBe("Confirmed"));
});

/** All of these came up when a first-time visitor pasted two messages of their own. */
describe("a reply one would not be ashamed to send", () => {
  it("does not ask whether a colour is in the project", () => {
    const text = reply("We want a website for our cake shop. oh and pls no pink, everyone does pink.");
    expect(text).toContain('We will leave out "pink", as you asked. Is that right?');
    expect(text).not.toContain("in or out");
  });
  it.each([
    ["Need a website. We would not want the video on the homepage.", "video on the homepage"],
    ["Need a website. We wouldn't want a chatbot.", "chatbot"],
  ])("takes a clear no for a no: %s", (text, thing) => {
    expect(reply(text)).toContain(`We will leave out "${thing}", as you asked. Is that right?`);
    expect(reply(text)).not.toContain("in or out");
  });
  it.each([
    ["Need a website. The logo stays as it is, please do not redesign it.", "logo"],
    ["Need a website. We already have a logo everybody likes, so please don't change it.", "logo"],
    ["Need a website. Don't touch the menu page.", "menu page"],
    ["Need a website with 5 pages. The menu page stays as it is.", "menu page"],
  ])("knows what should be left alone: %s", (text, thing) => {
    expect(reply(text)).toContain(`We take it that "${thing}" is not part of our work. Is that right?`);
    expect(reply(text)).not.toMatch(/in or out|hand over/);
  });
  it("does not take a change of mind for a no", () => expect(reply("Need a website. We dont need delivery stuff rn, maybe later.")).toContain("in or out"));
  it("still never confirms what should be left alone", () => {
    const text = "Need a website. The logo stays as it is, please do not redesign it.";
    expect(buildReview(text, [{ dimension: "deliverables", claim: "logo", status: "Confirmed", sourceQuote: "logo" }]).items.find((i) => i.sourceQuote === "logo")!.status).toBe("Unclear");
  });
  it("does not ask about half a phrase", () => expect(reply("We use Cliniko for appointments, so the website needs to link to that rather than being a separate system.")).not.toContain("link to"));
  it("still asks when the client is of two minds", () => expect(reply("Need a website. A newsletter would be nice, but that is not a priority for launch.")).toMatch(/newsletter/));
});

describe("what the client asks you", () => {
  it.each([
    "Could you also tell me whether you do ongoing maintenance, and what that would cost?",
    "Can you please tell me if you offer hosting?",
    "can u do it before diwali?",
    "Could you do this in two weeks?",
  ])("%s", (text) => expect(theyAsked(`We need a website. ${text}`)).toEqual([text]));
  it("keeps the wish that is inside a question", () => {
    const text = "We need a website. can u do it before diwali?";
    const { items } = buildReview(text, withoutModel(text));
    expect(items.find((i) => i.dimension === "timeline")!.sourceQuote).toMatch(/before diwali/);
  });
  it("gives no date before the points are settled", () => {
    const text = "We need a website. can u do it before diwali?";
    expect(askedBack(text, clientQuestions(text)).join()).toContain("We can answer that properly once we have the points above.");
  });
  it.each(["Can you do a logo for us?", "Could you do a website with a booking form?", "Can you make it blue?"])("a request is not a question: %s", (text) => expect(theyAsked(text)).toEqual([]));
});
