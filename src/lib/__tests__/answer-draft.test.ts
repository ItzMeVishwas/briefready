import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { answerText, briefSoFar, choiceWords, dayInWords, dayKey, firmKey, judge, lineOf, NO_DEADLINE, progressOf, replyOf, thingKey } from "@/lib/answers/draft";
import { exampleFor, kindOf } from "@/lib/answers/kinds";
import { SAMPLES } from "@/lib/samples";
import { reviewedState } from "./helpers";

const ask = askOf(reviewedState(SAMPLES[1].text))!;
const date = ask.questions.find((q) => q.form === "date")!;
const pages = ask.questions.find((q) => q.form === "text")!;
const negation = askOf(reviewedState(SAMPLES[3].text))!;
const choice = negation.questions.find((q) => q.form === "choice")!;

describe("what the client fills in", () => {
  it("writes a day out in words, so nobody mixes up the day and the month", () => {
    expect(dayInWords("2027-02-14")).toBe("14 February 2027");
    for (const odd of ["", "14/02/2027", "2027-13-45", "2027-2-4"]) expect(dayInWords(odd)).toBeNull();
  });

  it.each([["fixed", "14 February 2027, and it is fixed"], ["moves", "14 February 2027, but it can move"], ["", "14 February 2027"]])("a day that is %s is a clear answer", (firm, text) => {
    const draft = { [dayKey(date.id)]: "2027-02-14", [firmKey(date.id)]: firm };
    expect(answerText(date, draft)).toBe(text);
    expect(progressOf(date, draft)).toBe("clear");
  });

  it("takes no deadline for an answer", () => expect(judge(date, NO_DEADLINE).status).toBe("Confirmed"));

  it("knows an answer that is clear, one that is still open, and none", () => {
    const [scope] = ask.questions.filter((q) => q.id === "scope-vague");
    expect(progressOf(scope, {})).toBe("empty");
    expect(progressOf(scope, { [scope.id]: "   " })).toBe("empty");
    expect(progressOf(scope, { [scope.id]: "something simple" })).toBe("open");
    expect(progressOf(scope, { [scope.id]: "no shop" })).toBe("clear");
  });

  it("is done with a choice only when every thing has one", () => {
    const one = { [thingKey(choice.id, 0)]: "out" };
    expect(progressOf(choice, one)).toBe("empty");
    expect(progressOf(choice, { ...one, [thingKey(choice.id, 1)]: "in" })).toBe("clear");
  });

  it("sends what was answered and nothing else", () => {
    expect(replyOf(ask, {})).toBeNull();
    expect(replyOf(ask, { [pages.id]: " no shop ", [`${pages.id}x`]: "stray" })).toEqual({ ref: ask.ref, answers: [{ id: pages.id, question: pages.text, text: "no shop", thing: null, choice: null }] });
    expect(replyOf(negation, { [thingKey(choice.id, 1)]: "out", [thingKey(choice.id, 0)]: "sideways" })!.answers).toEqual([
      { id: choice.id, question: choice.text, text: "Leave it out", thing: choice.things[1].words, choice: "out" },
    ]);
  });

  it("asks a client who already said no whether that still holds", () => {
    expect(choiceWords("out", true)).toBe("That is right");
    expect(choiceWords("in", true)).toBe("This has changed");
  });

  it("fills the brief while the client answers, and only with answers that are clear", () => {
    const part = (draft: Record<string, string>, id: string) => {
      const { clarity, lines } = briefSoFar(ask, draft);
      return [clarity.parts.find((p) => p.id === id)!.state, ...lines[id].map((l) => l.text)];
    };
    expect(part({}, "timeline")).toEqual(["missing"]);
    expect(part({}, "features")).toEqual(["confirmed", "Booking form"]);
    expect(part({ [dayKey(date.id)]: "2027-02-14" }, "timeline")).toEqual(["confirmed", "14 February 2027"]);
    expect(part({ "content-missing": "maybe" }, "content")).toEqual(["unclear"]);
    expect(part({ "content-missing": "the logo is ready" }, "content")).toEqual(["confirmed", "The logo is ready"]);
    expect(briefSoFar(ask, {}).clarity.settled).toBe(2);
    expect(briefSoFar(negation, { [thingKey(choice.id, 0)]: "out", [thingKey(choice.id, 1)]: "in" }).lines[choice.part].map((l) => l.text)).toEqual(expect.arrayContaining(["Not included: blog", "newsletter"]));
  });

  it("shows the client the same line the brief will get", () => {
    const style = ask.questions.find((q) => q.id === "style-vague")!;
    expect(lineOf(style, "aesop.com")).toBe("\u201cclean\u201d means: aesop.com");
    expect(lineOf({ ...style, text: "Which look do you want?" }, "aesop.com")).toBe("aesop.com");
  });

  it("shows an example that would pass its own check", () => {
    for (const id of ["deliverables-missing", "deliverables-pages", "features-missing", "content-missing", "responsibilities-missing", "constraints-missing", "budget-vague", "budget-guess", "scope-vague", "comparison", "style-vague", "style-alike", "style-easy", "style-unmeasured", "done-missing"]) {
      expect(kindOf(id).form).toBe("text");
      expect(judge({ ...pages, id }, exampleFor(id).replace("For example: ", "")), id).toMatchObject({ status: "Confirmed" });
    }
  });
});
