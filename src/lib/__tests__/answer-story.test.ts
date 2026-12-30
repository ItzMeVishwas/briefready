import { describe, expect, it } from "vitest";
import { askOf } from "@/lib/answers/ask";
import { answerStory } from "@/lib/landing/answer-story";
import { reviewOffline, STORY_SAMPLE } from "@/lib/landing/story";

describe("the client's answers on the landing page", () => {
  const beats = answerStory();
  const settled = beats.map((b) => b.settled);

  it("starts from what the message alone settles, in the client's words", () => {
    expect(beats[0]).toMatchObject({ settled: 2, question: null });
    const said = beats[0].parts.filter((p) => p.state === "confirmed").map((p) => p.line!.toLowerCase());
    expect(said).toEqual(["landing page", "booking form"]);
    for (const words of said) expect(STORY_SAMPLE.text.toLowerCase()).toContain(words);
  });

  it("holds back exactly one answer, and the brief does not gain a word from it", () => {
    const held = beats.flatMap((b, i) => (b.nudge ? [i] : []));
    expect(held).toHaveLength(1);
    expect(settled[held[0]]).toBe(settled[held[0] - 1]);
    expect(beats[held[0]].parts.map((p) => p.line)).toEqual(beats[held[0] - 1].parts.map((p) => p.line));
  });

  it("never loses ground, and ends with all seven parts settled", () => {
    for (let i = 1; i < settled.length; i++) expect(settled[i]).toBeGreaterThanOrEqual(settled[i - 1]);
    expect(settled.at(-1)).toBe(7);
    expect(beats.at(-1)!.parts.every((p) => p.state === "confirmed" && p.line)).toBe(true);
  });

  it("asks each question the review really asks, and shows an answer for each", () => {
    const asked = new Set(beats.flatMap((b) => b.question ?? []));
    expect([...asked].sort()).toEqual(askOf(reviewOffline(STORY_SAMPLE.text))!.questions.map((q) => q.text).sort());
    for (const beat of beats) if (beat.question) expect(beat.answer).toBeTruthy();
  });
});
