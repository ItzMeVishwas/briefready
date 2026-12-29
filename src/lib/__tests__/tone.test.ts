import { describe, expect, it } from "vitest";
import { composeMessage, formatQuestions, TONES } from "@/lib/composer/questions";
import { lengthNote, measureText } from "@/lib/composer/length";
import { initialState, parseSaved, reduce } from "@/lib/workspace/state";

const QUESTIONS = [
  { priority: "P1" as const, text: "Which pages do you need?" },
  { priority: "P2" as const, text: "What date do you need this live?" },
];
const FORMATS = ["email", "chat"] as const;

describe("tone", () => {
  it("offers three tones and starts on Warm", () => {
    expect(TONES).toEqual(["concise", "warm", "direct"]);
    expect(initialState.tone).toBe("warm");
    expect(formatQuestions(QUESTIONS, "email")).toBe(formatQuestions(QUESTIONS, "email", "warm"));
  });

  it.each(FORMATS)("changes only the words around the questions in %s", (format) => {
    const messages = TONES.map((tone) => composeMessage(QUESTIONS, format, tone)!);
    expect(new Set(messages.map((m) => JSON.stringify([m.opening, m.closing]))).size).toBe(3);
    expect(new Set(messages.map((m) => JSON.stringify(m.groups))).size).toBe(1);
  });

  it.each(FORMATS)("is always the same text for the same choice in %s", (format) => {
    for (const tone of TONES) expect(formatQuestions(QUESTIONS, format, tone)).toBe(formatQuestions(QUESTIONS, format, tone));
  });

  it.each(FORMATS)("is shortest when Concise, in %s", (format) => {
    const [concise, warm] = TONES.map((tone) => formatQuestions(QUESTIONS, format, tone).length);
    expect(concise).toBeLessThan(warm);
  });

  it("promises nothing the client did not hear: no price, date or deadline", () => {
    for (const format of FORMATS)
      for (const tone of TONES) {
        const { opening, closing } = composeMessage(QUESTIONS, format, tone)!;
        expect([...opening, ...closing].join(" ")).not.toMatch(/\d|today|tomorrow|week|free|discount|guarantee/i);
      }
  });

  it("is remembered, and an older saved session still opens", () => {
    const direct = reduce(initialState, { type: "tone", tone: "direct" });
    expect(parseSaved(JSON.stringify(direct))!.tone).toBe("direct");
    const older = JSON.stringify({ ...initialState, tone: undefined });
    expect(older).not.toContain("tone");
    expect(parseSaved(older)!.tone).toBe("warm");
  });
});

describe("message length", () => {
  it("counts words and characters the way a reader would", () => {
    expect(measureText("Hi! Quick questions — before we start:\n\n1. Which pages?")).toMatchObject({ words: 9, characters: 55 });
    expect(measureText("👋 Hi")).toMatchObject({ words: 1, characters: 4 });
    expect(measureText("")).toEqual({ words: 0, characters: 0, seconds: 0 });
  });
  it("reads at 230 words a minute", () => {
    expect(measureText("word ".repeat(230)).seconds).toBe(60);
  });
  it.each([
    ["one two three", "3 words, 13 characters, 5 s read"],
    ["word ".repeat(80).trim(), "80 words, 399 characters, 20 s read"],
    ["word ".repeat(400).trim(), "400 words, 1,999 characters, 2 min read"],
    ["word", "1 word, 4 characters, 5 s read"],
  ])("says it in one line", (text, note) => expect(lengthNote(text)).toBe(note));
});
