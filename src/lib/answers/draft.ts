import { NOT_INCLUDED, SAYS_NO } from "../composer/brief";
import { firstAsked } from "../composer/questions";
import { DIMENSIONS } from "../dimensions";
import type { Clarity, ClarityState } from "../workspace/clarity";
import { judgeAnswer, type Verdict } from "./judge";
import { answerLine } from "./kinds";
import type { Ask, AskQuestion, Reply } from "./link";

/** What the client has filled in so far: words by question, a day as the calendar gives it, and in or out by thing. */
export type Draft = Record<string, string>;

export const dayKey = (id: string) => `${id}/day`;
export const firmKey = (id: string) => `${id}/firm`;
export const thingKey = (id: string, i: number) => `${id}/${i}`;

export const NO_DEADLINE = "There is no fixed deadline";
const FIRM: Record<string, string> = { fixed: ", and it is fixed", moves: ", but it can move" };

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** "2027-02-14" in words. A day written in figures is read differently in different countries. */
export function dayInWords(value: string): string | null {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  return day && !Number.isNaN(day.getTime()) ? DAY.format(day) : null;
}

export const choiceWords = (choice: "in" | "out", saysNo: boolean) =>
  saysNo ? (choice === "out" ? "That is right" : "This has changed") : choice === "out" ? "Leave it out" : "Include it";

/** The answer as it will be sent, or an empty text. */
export function answerText(question: AskQuestion, draft: Draft): string {
  const { id, form } = question;
  if (form === "choice") return "";
  const day = form === "date" ? dayInWords(draft[dayKey(id)] ?? "") : null;
  return day ? day + (FIRM[draft[firmKey(id)]] ?? "") : (draft[id] ?? "").trim();
}

export type Progress = "clear" | "open" | "empty";

export function progressOf(question: AskQuestion, draft: Draft): Progress {
  if (question.form === "choice") return question.things.every((_, i) => draft[thingKey(question.id, i)]) ? "clear" : "empty";
  const text = answerText(question, draft);
  return !text ? "empty" : judge(question, text).status === "Confirmed" ? "clear" : "open";
}

export const judge = ({ id, text: question }: AskQuestion, text: string): Verdict => judgeAnswer(firstAsked(id), text, question);

/** Everything that was answered. Questions left open are simply not in it. */
export function replyOf(ask: Ask, draft: Draft): Reply | null {
  const answers = ask.questions.flatMap((q): Reply["answers"] => {
    const common = { id: q.id, question: q.text };
    if (q.form === "choice") {
      return q.things.flatMap(({ words, no }, i) => {
        const choice = draft[thingKey(q.id, i)];
        return choice === "in" || choice === "out" ? [{ ...common, text: choiceWords(choice, no), thing: words, choice }] : [];
      });
    }
    const text = answerText(q, draft);
    return text ? [{ ...common, text, thing: null, choice: null }] : [];
  });
  return answers.length > 0 ? { ref: ask.ref, answers } : null;
}

/** The client's words a question repeats, still in their quotation marks. */
const quotedIn = (question: string) => question.match(/"[^"]*"(?:(?:, | and )"[^"]*")*/)?.[0] ?? "";

/** The line an answer adds to the brief. */
export const lineOf = ({ id, text: question }: AskQuestion, text: string) => answerLine(firstAsked(id), question, text, { words: quotedIn(question) });

const thingLine = (words: string, choice: string) => (choice === "in" ? words : SAYS_NO.test(words) ? words : NOT_INCLUDED + words);

export interface SoFar {
  clarity: Clarity;
  /** What each part says already. `own` marks what came from an answer on this page. */
  lines: Record<string, Array<{ text: string; own: boolean }>>;
}

/** The brief as it stands while the client answers: what the message made clear, and each answer that is clear enough. */
export function briefSoFar(ask: Ask, draft: Draft): SoFar {
  const lines: SoFar["lines"] = {};
  const parts = DIMENSIONS.map(({ id, label }) => {
    const asked = ask.questions.filter((q) => q.part === id);
    const own = asked.flatMap((q) =>
      q.form === "choice"
        ? q.things.flatMap(({ words }, i) => (draft[thingKey(q.id, i)] ? [thingLine(words, draft[thingKey(q.id, i)])] : []))
        : progressOf(q, draft) === "clear" ? [lineOf(q, answerText(q, draft))] : [],
    );
    lines[id] = [...ask.said.filter((s) => s.part === id).map(({ text }) => ({ text, own: false })), ...own.map((text) => ({ text, own: true }))];
    const open = asked.filter((q) => progressOf(q, draft) !== "clear");
    const state: ClarityState = open.length === 0 ? (lines[id].length > 0 ? "confirmed" : "missing") : lines[id].length > 0 || open.some((q) => progressOf(q, draft) === "open") ? "unclear" : "missing";
    return { id, label, state };
  });
  const settled = parts.filter((p) => p.state === "confirmed").length;
  return { lines, clarity: { parts, settled, partly: parts.filter((p) => p.state === "unclear").length, total: parts.length, percent: Math.round((settled / parts.length) * 100) } };
}
