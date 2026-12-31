import { exclusionLine } from "../composer/brief";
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

export const choiceWords = (choice: "in" | "out", saysNo: boolean, stays?: boolean) =>
  stays ? (choice === "out" ? "Keep it as it is" : "Work on it too") : saysNo ? (choice === "out" ? "That is right" : "This has changed") : choice === "out" ? "Leave it out" : "Include it";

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
      return q.things.flatMap(({ words, no, stays }, i) => {
        const choice = draft[thingKey(q.id, i)];
        return choice === "in" || choice === "out" ? [{ ...common, text: choiceWords(choice, no, stays), thing: words, choice }] : [];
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

const thingLine = (words: string, choice: string, stays?: boolean) => (choice === "in" ? words : exclusionLine(words, stays));

export interface SoFar {
  clarity: Clarity;
  /** What each part says already. `own` marks what came from an answer on this page. */
  lines: Record<string, Array<{ text: string; own: boolean }>>;
}

/** The brief as it stands while the client answers: what the message made clear, and each answer that is clear enough. */
export function briefSoFar(ask: Ask, draft: Draft): SoFar {
  const lines: SoFar["lines"] = {};
  const says = (id: string) => ask.said.some((s) => s.part === id);
  const parts = DIMENSIONS.map(({ id, label }) => {
    const asked = ask.questions.flatMap((q): Array<{ progress: Progress; lines: string[]; extra?: true }> => {
      if (q.form !== "choice") {
        if (q.part !== id) return [];
        const progress = progressOf(q, draft);
        return [{ progress, extra: q.extra, lines: progress === "clear" ? [lineOf(q, answerText(q, draft))] : [] }];
      }
      // One question can ask about things of several parts.
      const things = q.things.map(({ words, stays, part = q.part }, i) => ({ words, stays, part, choice: draft[thingKey(q.id, i)] }));
      const here = things.filter((t) => t.part === id);
      // They are read together, under the question's own part, unless that would leave another part without a line.
      const shown = things.filter((t) => (says(t.part) ? q.part : t.part) === id).flatMap((t) => (t.choice ? [thingLine(t.words, t.choice, t.stays)] : []));
      return here.length + shown.length === 0 ? [] : [{ progress: here.every((t) => t.choice) ? "clear" : "empty", lines: shown }];
    });
    const own = asked.flatMap((q) => q.lines);
    lines[id] = [...ask.said.filter((s) => s.part === id).map(({ text }) => ({ text, own: false })), ...own.map((text) => ({ text, own: true }))];
    const isSettled = ask.settled?.includes(id);
    const open = asked.filter((q) => q.progress === "open" || (q.progress === "empty" && !q.extra && !isSettled));
    // Nothing is asked about it here, but the workspace still counts it as open.
    const leftOpen = ask.settled !== undefined && !isSettled && asked.length === 0;
    const state: ClarityState = open.length === 0 && !leftOpen ? (lines[id].length > 0 ? "confirmed" : "missing") : lines[id].length > 0 || open.some((q) => q.progress === "open") ? "unclear" : "missing";
    return { id, label, state };
  });
  const settled = parts.filter((p) => p.state === "confirmed").length;
  return { lines, clarity: { parts, settled, partly: parts.filter((p) => p.state === "unclear").length, total: parts.length, percent: Math.round((settled / parts.length) * 100) } };
}
