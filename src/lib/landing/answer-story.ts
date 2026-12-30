import { askOf } from "../answers/ask";
import { briefSoFar, judge, type Draft } from "../answers/draft";
import type { DimensionId } from "../dimensions";
import type { ClarityState } from "../workspace/clarity";
import { reviewOffline, STORY_SAMPLE } from "./story";

/** Our own example answers to the questions the salon sample raises. What the page shows of them is worked out by the real check. */
const ANSWERS: Array<[question: string, answer: string]> = [
  ["timeline-unclear", "As soon as possible"],
  ["timeline-unclear", "14 February 2027"],
  ["content-missing", "The logo and 12 photos are ready. You write the text."],
  ["responsibilities-missing", "Asha sends the photos and approves each step"],
  ["constraints-missing", "Up to $900, on WordPress"],
  ["scope-vague", "No blog, no shop, no login"],
  ["style-vague", "White background, one photo in each section"],
  ["done-missing", "When a test booking reaches our inbox"],
];

export interface Beat {
  /** Null while there is only the message. */
  question: string | null;
  answer: string | null;
  /** What the client is told when an answer is too vague to use. */
  nudge: string | null;
  part: DimensionId | null;
  settled: number;
  parts: Array<{ id: DimensionId; label: string; state: ClarityState; line: string | null }>;
}

/** The brief of the salon sample after each answer, one step at a time. */
export function answerStory(): Beat[] {
  const ask = askOf(reviewOffline(STORY_SAMPLE.text))!;
  const draft: Draft = {};
  const beat = (about: Pick<Beat, "question" | "answer" | "nudge" | "part">): Beat => {
    const { clarity, lines } = briefSoFar(ask, draft);
    return {
      ...about,
      settled: clarity.settled,
      parts: clarity.parts.map(({ id, label, state }) => ({ id, label, state, line: lines[id].map((l) => l.text).join("; ") || null })),
    };
  };
  return [
    beat({ question: null, answer: null, nudge: null, part: null }),
    ...ANSWERS.map(([id, answer]) => {
      const question = ask.questions.find((q) => q.id === id)!;
      draft[id] = answer;
      return beat({ question: question.text, answer, nudge: judge(question, answer).nudge, part: question.part });
    }),
  ];
}
