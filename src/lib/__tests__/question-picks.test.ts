import { describe, expect, it } from "vitest";
import { composeMessage, formatQuestions } from "@/lib/composer/questions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import { SAMPLES } from "@/lib/samples";
import { initialState, parseSaved, questionRows, reduce } from "@/lib/workspace/state";

const text = SAMPLES[1].text;
const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
const response = { items, vagueTerms, telemetry: { engine: "t", vagueCount: 0, cached: false, latencyMs: 0, ...counts } };
const state = reduce(initialState, { type: "reviewed", text, response });

describe("choosing questions", () => {
  it("includes every question until the user unticks one", () => {
    expect(questionRows(state).every((q) => q.included)).toBe(true);
    const [first, second] = questionRows(state);
    const next = reduce(state, { type: "toggleQuestion", id: first.id });
    expect(questionRows(next).find((q) => q.id === first.id)?.included).toBe(false);
    expect(questionRows(next).find((q) => q.id === second.id)?.included).toBe(true);
    expect(questionRows(reduce(next, { type: "toggleQuestion", id: first.id }))).toEqual(questionRows(state));
  });

  it("starts with every question ticked after a new review", () => {
    const next = reduce(state, { type: "toggleQuestion", id: questionRows(state)[0].id });
    const again = reduce(next, { type: "reviewed", text, response });
    expect(questionRows(again).every((q) => q.included)).toBe(true);
  });

  it("still opens sessions saved before questions could be unticked", () => {
    const old = JSON.parse(JSON.stringify(state));
    delete old.questions.skipped;
    expect(parseSaved(JSON.stringify(old))).toEqual(state);
  });
});

describe("composeMessage", () => {
  const questions = questionRows(state);

  it("numbers questions from 1 across groups, with no gaps after one is dropped", () => {
    const numbers = (list: typeof questions) => composeMessage(list, "email")!.groups.flatMap((g) => g.questions.map((q) => q.n));
    expect(numbers(questions)).toEqual(questions.map((_, i) => i + 1));
    expect(numbers(questions.slice(1))).toEqual(questions.slice(1).map((_, i) => i + 1));
  });

  it.each(["email", "chat"] as const)("previews exactly what the %s copy contains", (format) => {
    const message = composeMessage(questions, format)!;
    const copied = formatQuestions(questions, format);
    for (const line of [...message.opening, ...message.closing]) expect(copied).toContain(line);
    for (const g of message.groups) for (const q of g.questions) expect(copied).toContain(`${q.n}. ${q.text}`);
    expect(copied.includes("Subject: ")).toBe(message.subject !== null);
  });

  it("has nothing to show when no question is ticked", () => {
    expect(composeMessage([], "email")).toBeNull();
  });
});
