import { describe, expect, it } from "vitest";
import { judgeAnswer } from "@/lib/answers/judge";
import { exampleFor } from "@/lib/answers/kinds";
import { askedAbout } from "@/lib/composer/questions";
import { answerStory } from "@/lib/landing/answer-story";
import { effectiveItems } from "@/lib/workspace/state";
import { propose, reviewedState } from "./helpers";

/** Every question of the app's own that is answered in words. */
const IN_WORDS = [
  "deliverables-missing", "deliverables-pages", "features-missing", "use-missing", "content-missing", "responsibilities-missing", "done-missing",
  "scope-vague", "comparison", "style-alike", "style-easy", "style-unmeasured", "unclear-features-2",
];
const status = (id: string, text: string, question = "") => judgeAnswer(id, text, question).status;

describe("an answer that answers something else", () => {
  it.each(["banana", "asdf qwer", "I like turtles", "lol", "xyz"])("is not enough: %s", (text) => {
    for (const id of [...IN_WORDS, "constraints-missing", "budget-vague", "timeline-missing", "style-vague"]) {
      const { status, reason, nudge } = judgeAnswer(id, text);
      expect(status, id).toBe("Unclear");
      expect(reason && nudge, id).toBeTruthy();
    }
  });

  it.each(["how much will it cost?", "How long does it take", "can you call me?", "What do you mean?", "kitna lagega?"])("a question is not an answer: %s", (text) => {
    for (const id of [...IN_WORDS, "constraints-missing", "timeline-missing", "style-vague"]) {
      expect(judgeAnswer(id, text), id).toMatchObject({ status: "Unclear", reason: "The client asks something here, instead of answering." });
    }
  });

  it.each(["The 17th is fine", "14 February", "by 3 March please", "17th", "2027-02-14"])("a day is no answer to a question that asks for none: %s", (text) => {
    for (const id of [...IN_WORDS, "constraints-missing", "budget-vague", "budget-guess"]) expect(judgeAnswer(id, text), id).toMatchObject({ status: "Unclear", reason: "There is only a date in this answer." });
  });

  it("holds for the questions people add themselves from the app's list, and for no others", () => {
    expect(status("user-1", "banana", "How many rounds of changes are included?")).toBe("Unclear");
    expect(status("user-1", "Two", "How many rounds of changes are included?")).toBe("Confirmed");
    expect(status("user-1", "Banana", "What is the name of your shop?")).toBe("Confirmed");
    expect(status("user-1", "14 February", "When is your birthday?")).toBe("Confirmed");
  });
});

describe("short answers people really give", () => {
  it.each([
    ["deliverables-missing", "logo"], ["deliverables-missing", "A website"], ["deliverables-missing", "just the app"], ["deliverables-missing", "visiting cards"],
    ["deliverables-pages", "Only one page"], ["deliverables-pages", "Home, About"], ["deliverables-pages", "just home"], ["deliverables-pages", "5"],
    ["features-missing", "None"], ["features-missing", "booking"], ["features-missing", "chat and maps"], ["features-missing", "dark mode"], ["features-missing", "login"], ["features-missing", "Recipes, quizzes, newsletter"],
    ["use-missing", "Instagram"], ["use-missing", "on our stall"], ["use-missing", "stickers"], ["use-missing", "A4 and A3"], ["use-missing", "two minutes"],
    ["content-missing", "everything is ready"], ["content-missing", "nothing yet"], ["content-missing", "only the logo"], ["content-missing", "Drive folder"], ["content-missing", "logo ready hai"], ["content-missing", "sab ready hai"],
    ["responsibilities-missing", "Asha"], ["responsibilities-missing", "me"], ["responsibilities-missing", "my wife"], ["responsibilities-missing", "I will"], ["responsibilities-missing", "main karunga"],
    ["done-missing", "when it's live"], ["done-missing", "I approve it"], ["done-missing", "all pages work"], ["done-missing", "10 test orders"],
    ["scope-vague", "the blog"], ["scope-vague", "No shop"], ["comparison", "booking and maps"], ["style-alike", "the big photos"], ["style-easy", "change prices"], ["style-unmeasured", "loads in 2 seconds"],
    ["constraints-missing", "50k"], ["constraints-missing", "2 lakh"], ["budget-vague", "17000"], ["budget-guess", "Yes, up to $2,000"],
    ["constraints-missing", "Up to $2,000, is that ok?"], ["done-missing", "When a test booking arrives in my inbox"], ["features-missing", "\u092c\u0941\u0915\u093f\u0902\u0917"],
  ])("%s takes: %s", (id, text) => expect(status(id, text)).toBe("Confirmed"));

  it("takes every example the empty box shows", () => {
    const works = ["website", "a logo", "Fix the checkout", "photograph our wedding", "edit 8 YouTube videos", "edit our podcast", "a dashboard", "ten blog articles", "something else entirely"];
    let seen = 0;
    for (const work of works) {
      const state = reviewedState(work, [propose("deliverables", work)]);
      for (const { id, text } of askedAbout(effectiveItems(state), state.reviewed!.response.vagueTerms)) {
        const example = exampleFor(id, text).match(/^For example: (.+)$/)?.[1];
        if (!example) continue;
        seen++;
        expect(judgeAnswer(id, example, text), `${work}: ${text} ${example}`).toMatchObject({ status: "Confirmed" });
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("still takes what the landing page accepts, and sends back what it sends back", () => {
    expect(answerStory().map((b) => Boolean(b.nudge))).toEqual([false, true, false, false, false, false, false, false, false]);
  });
});

/** Said by a first-time visitor who played the client. Each of them had passed as clear. */
describe("an answer that hands the question back, politely", () => {
  it.each(["idk u decide", "not decided", "whatever you want", "you choose", "dunno yet", "I guess the usual", "no clue tbh", "surprise me", "aap hi decide karo", "haven't thought about it"])("stays open: %s", (text) => {
    for (const id of [...IN_WORDS, "constraints-missing", "timeline-missing", "style-vague"]) expect(status(id, text), id).toBe("Unclear");
  });
  it.each(["my cousin i guess", "probably my wife", "hopefully my brother"])("a guess about who does it stays open: %s", (text) => expect(status("responsibilities-missing", text)).toBe("Unclear"));
  it.each(["when it looks good", "when I'm happy with it", "when we are satisfied", "once it feels right", "when i like it", "when it's perfect"])("a finish line nobody can check stays open: %s", (text) =>
    expect(judgeAnswer("done-missing", text)).toMatchObject({ status: "Unclear", nudge: expect.stringMatching(/check/) }));
  it.each([["deliverables-pages", "the usual ones"], ["features-missing", "the normal stuff"], ["features-missing", "just the basics"], ["content-missing", "the usual"]])("%s: \u201c%s\u201d names nothing", (id, text) => expect(status(id, text)).toBe("Unclear"));

  it.each([
    ["done-missing", "When I approve it"], ["done-missing", "When it loads in 2 seconds and looks good on an iPhone 12"], ["done-missing", "When my partner Asha is happy with the three test orders"],
    ["responsibilities-missing", "You decide on hosting, I will approve the design"], ["features-missing", "Visitors choose a day and a barber"], ["deliverables-pages", "Home, Services and the usual contact page"],
    ["use-missing", "Whatever fits an A5 flyer, printed on both sides"],
  ])("%s still takes: %s", (id, text) => expect(status(id, text)).toBe("Confirmed"));
});
