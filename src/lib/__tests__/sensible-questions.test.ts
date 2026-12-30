import { describe, expect, it } from "vitest";
import { judgeAnswer } from "@/lib/answers/judge";
import { answerLine, exampleFor } from "@/lib/answers/kinds";
import type { DimensionId } from "@/lib/dimensions";
import { askedAbout, composeQuestions } from "@/lib/composer/questions";
import { withoutModel } from "@/lib/fallback/asks";
import { buildReview } from "@/lib/review";

type Claim = [DimensionId, string];
/** The questions a client would get when the AI has found exactly these points. */
const asked = (text: string, ...claims: Claim[]) => {
  const { items, vagueTerms } = buildReview(text, claims.map(([dimension, quote]) => ({ dimension, claim: quote, status: "Confirmed", sourceQuote: quote })));
  return composeQuestions(items, vagueTerms).map((q) => q.text).join("\n");
};

describe("nobody is asked for a budget they have just given", () => {
  it.each(["2000 rs", "2500 rs", "40000", "five thousand", "4000 per month", "3500 dunga", "20 hazaar budget", "500 per class", "$3-4k", "6 lakhs", "1.5 lakh", "22L", "15k", "\u00a31,100", "60k", "8 dollars each"])("%s", (amount) =>
    expect(asked(`Logo for my shop. ${amount}`, ["deliverables", "Logo"], ["constraints", amount])).not.toMatch(/budget/i));
  it.each(["WordPress", "300 words", "5 pages max", "mobile friendly", "GDPR"])("but %s is no budget", (limit) =>
    expect(asked(`Site for my shop. ${limit}`, ["deliverables", "Site"], ["constraints", limit])).toMatch(/budget range/));
});

describe("a figure or a date is never asked to be in or out", () => {
  it("asks about an amount as an amount", () => {
    const text = "Logo please. Not for $900.";
    expect(asked(text, ["deliverables", "Logo"], ["constraints", "$900"])).not.toMatch(/in or out/);
  });
  it("asks about a date as a date", () => {
    const questions = asked("A shoot please. We can't do 3 July.", ["deliverables", "shoot"], ["timeline", "3 July"]);
    expect(questions).not.toMatch(/in or out/);
    expect(questions).toContain('You wrote "3 July" next to a no. Is that a date to avoid, or the date to plan for?');
  });
});

describe("the day of the event is the date", () => {
  it.each<[string, string, string]>([
    ["We need a photographer. Our wedding is October 3 in Asheville.", "photographer", "Our wedding is October 3"],
    ["Decor and sound please, we are getting married on 12 September.", "Decor and sound", "getting married on 12 September"],
  ])("%s", (text, thing, day) => expect(asked(text, ["deliverables", thing], ["timeline", day])).not.toMatch(/What date do you need this/));
  it("but a website has to be ready before it", () =>
    expect(asked("We need a website. Our wedding is October 3.", ["deliverables", "website"], ["timeline", "Our wedding is October 3"])).toMatch(/What date do you need this/));
});

describe("how it is finished", () => {
  it.each([["Approved when both founders say yes.", "when both founders say yes"], ["It's good to go once I've read it aloud.", "good to go once I've read it aloud"]])("%s", (sentence, quote) =>
    expect(asked(`Investor deck. ${sentence}`, ["deliverables", "Investor deck"], ["done", quote])).not.toMatch(/How will you decide/));
});

describe("questions that fit the work", () => {
  it("does not ask how long a film should be when that is known", () => {
    const questions = asked("A 3-minute film for our gala.", ["deliverables", "3-minute film"]);
    expect(questions).toContain("Where will it be shown?");
    expect(questions).not.toContain("how long");
  });
  it("still asks when it is not", () => expect(asked("A film for our gala.", ["deliverables", "film"])).toContain("Where will it be shown, and how long should it be?"));
  it("asks about a torn photo as a picture, not as broken software", () => {
    const questions = asked("Old photo of my grandfather, torn, can you repair and color it?", ["deliverables", "Old photo of my grandfather"], ["deliverables", "repair and color it"]);
    expect(questions).not.toMatch(/logins|What should work/);
  });
  it("asks what something is for, whatever it is", () => expect(asked("We need decor for our sangeet.", ["deliverables", "decor"])).toContain("What is it for, and who is it for?"));
  it("takes the first thing asked for as the kind of work", () =>
    expect(asked("Take over our newsletter: two articles and a photo of the week.", ["deliverables", "newsletter"], ["deliverables", "photo of the week"])).not.toMatch(/must be in the pictures/));
  it("does not repeat a verb as if it were a thing", () => {
    const questions = asked("Need to redo our church website.", ["deliverables", "redo our church website"]);
    expect(questions).toContain("Which pages should it include?");
  });
});

describe("words that mean something else here", () => {
  it.each([
    ["Deck please. No stock photos, they look cheap.", "cheap"],
    ["Transcripts would be a nice extra someday.", "nice"],
    ["Logo chahiye. Monday tak mil jaye to accha", "accha"],
  ])("%s", (text, word) => expect(asked(text)).not.toContain(`"${word}"`));

  it("asks what comes along when somebody leaves a platform", () => {
    const questions = asked("We're moving from Wix. We need our products brought over.", ["deliverables", "products brought over"]);
    expect(questions).not.toContain('leave out "Wix"');
    expect(questions).toContain('You are moving away from "Wix". What has to come over from it?');
  });
  it("asks about a platform as a platform", () => {
    const questions = asked("Do you do Shopify? We need a store.", ["deliverables", "store"], ["constraints", "Shopify"]);
    expect(questions).not.toContain("What exactly is the limit there?");
  });
  it("hears no refusal in somebody's first time", () => expect(asked("Never had a website before. I need one page.", ["deliverables", "website"], ["deliverables", "one page"])).not.toMatch(/in or out/));
});

/** The questions as they come out when no AI can be reached. */
const askedWithoutAi = (text: string) => {
  const { items, vagueTerms } = buildReview(text, withoutModel(text));
  return composeQuestions(items, vagueTerms).map((q) => q.text).join("\n");
};

describe("work that has nothing to do with a website", () => {
  it.each([
    "Office interior, Baner\n* reception desk\n* 16 workstations\n* pantry\nHandover 1st April.",
    "2bhk flat in Thane. Want modular kitchen, wardrobes in both bedrooms and tv unit. 6 lakhs all in.",
    "Hi sir my daughter is in class 9, need maths tuition 3 days a week. fees upto 4000 per month ok",
  ])("%s", (text) => {
    const questions = askedWithoutAi(text);
    expect(questions).not.toMatch(/pages|need this live|photos and logo files|reading the content|platforms/);
    expect(questions).toContain("What exactly should we make or do for you?");
  });
  it.each(["Hi, can you help us?", "I want people to book classes online and pay there.", "Do you do Shopify? We need our products brought over."])("but not when it may well be one: %s", (text) =>
    expect(askedWithoutAi(text)).toContain("Which pages or deliverables do you need?"));
  it("counts the pages of a brochure as paper", () => {
    const questions = asked("A brochure, 8 pages, A5, for our clinic.", ["deliverables", "brochure"], ["deliverables", "8 pages"]);
    expect(questions).toContain("Where will it be used, and which sizes or file formats do you need?");
  });
  it("asks who reads a case study", () => expect(asked("We need four case studies.", ["deliverables", "four case studies"])).toContain("Who will read it"));
});

describe("dates that are not the date of the work", () => {
  it("does not take a second phase for the launch", () =>
    expect(askedWithoutAi("We want an app by the end of May 2027. If it goes well we'd look at Android next year.")).not.toContain("next year"));
  it("still asks about a loose launch date", () => expect(askedWithoutAi("We want an app. We'd like to launch it next year.")).toContain("next year"));
  it("does not ask about a date the message has replaced", () => {
    const text = "A landing page. The launch moved, it was 10 june but now its 24 june.";
    expect(asked(text, ["deliverables", "landing page"], ["timeline", "10 june"], ["timeline", "24 june"])).not.toContain("10 june");
    const { items } = buildReview(text, [{ dimension: "timeline", claim: "10 june", status: "Confirmed", sourceQuote: "10 june" }]);
    expect(items.find((i) => i.sourceQuote === "10 june")).toMatchObject({ status: "Unclear", reason: "The message gives another date in its place." });
  });
  it("hears no hurry in \u201cquick one\u201d", () => expect(askedWithoutAi("Quick one: we need a flyer.")).not.toContain('"Quick"'));
});

describe("what is in, and what is out", () => {
  it("takes a sign-in that has to work in a certain way as wanted", () =>
    expect(asked("My friend told me put AI chatbot but our farmers wont use all that and login should be by phone number otp", ["features", "login"])).not.toMatch(/in or out[^\n]*login/));
  it("writes back what a list marks as not required", () =>
    expect(asked("Office interior\n* pantry\n* server room - not reqd, moved to cloud", ["features", "server room - not reqd, moved to cloud"])).not.toMatch(/in or out/));
  it("does not ask about \u201call\u201d", () => expect(askedWithoutAi("I need one page. My mate reckons I need a blog and all that but I can't see me keeping it up.")).not.toContain('"all"'));
  it("hears a wish in \u201cI wouldn't say no to\u201d", () => {
    const questions = asked("Packaging for our granola. I wouldn't say no to a matching jar label if there's time.", ["deliverables", "Packaging"], ["deliverables", "matching jar label"]);
    expect(questions).not.toMatch(/in or out/);
    expect(questions).toContain('Do you want "matching jar label" in this project?');
  });
  it("still hears a plain no", () => expect(asked("A shop. We would say no to a blog.", ["deliverables", "shop"], ["features", "blog"])).toMatch(/blog/));
});

describe("limits that are still open", () => {
  it("asks whether an open limit applies", () =>
    expect(asked("An app please. Maybe Android as well?", ["deliverables", "app"], ["constraints", "Android"])).toContain('You mentioned "Android". Is that a must for this project?'));
  it("takes one euro sign or word like another", () => expect(asked("Translate my CV. 25 euro?", ["deliverables", "Translate my CV"], ["constraints", "25 euro"])).toContain('You mentioned "25 euro". Is that the budget we should plan within?'));
  it("reads a sentence that starts with the budget", () => expect(asked("A store please. Budget is flexible.", ["deliverables", "store"])).toContain('You wrote "Budget is flexible". What budget range does that mean?'));
});

describe("the client's page", () => {
  it.each<[string, Claim[], string]>([
    ["We're moving from Wix. We need our products brought over.", [["deliverables", "products brought over"]], "moved-from"],
    ["A 3-minute film for our gala.", [["deliverables", "3-minute film"]], "use-missing"],
    ["Edit our podcast, 45 min episodes.", [["deliverables", "Edit our podcast, 45 min episodes"]], "use-missing"],
    ["Old photo of my grandfather, can you repair it?", [["deliverables", "Old photo of my grandfather"], ["deliverables", "repair it"]], "content-missing"],
    ["We need decor for our sangeet.", [["deliverables", "decor"]], "use-missing"],
  ])("shows an example that is a good answer: %s", (text, claims, id) => {
    const { items, vagueTerms } = buildReview(text, claims.map(([dimension, quote]) => ({ dimension, claim: quote, status: "Confirmed", sourceQuote: quote })));
    const question = askedAbout(items, vagueTerms).find((q) => q.id === id)!;
    const example = exampleFor(id, question.text).replace("For example: ", "");
    expect(judgeAnswer(id, example, question.text)).toMatchObject({ status: "Confirmed" });
    if (id === "moved-from") expect(answerLine(id, question.text, "all 120 products", question)).toBe("To bring over from \u201cWix\u201d: all 120 products");
  });
});
