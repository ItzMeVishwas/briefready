import type { Priority } from "../composer/questions";
import { maskPII } from "../pii/masker";
import type { AuditLine } from "./audit";

const WHEN = /\b(?:time(?:line|frame)?|timing|dates?|deadline|schedule|launch|milestones?|duration)\b/i;

type Asked = Pick<AuditLine, "verdict" | "denied" | "section" | "label" | "text">;
export interface AddedQuestion { priority: Priority; text: string }

const quoted = ({ text }: Pick<AuditLine, "text">) => `\u201c${text.replace(/[.\s]+$/, "")}\u201d`;

/** What to ask the client about a line, or null where there is nothing to ask. The question quotes the other AI and adds nothing. */
export function questionFor(line: Asked): AddedQuestion | null {
  const { verdict, denied, section, label } = line;
  if (verdict !== "none" && verdict !== "partly") return null;
  if (denied) return { priority: "P1", text: `Should this be left out: ${quoted(line)}?` };
  return WHEN.test(label ?? section ?? "")
    ? { priority: "P2", text: `Is this right for the timeline: ${quoted(line)}?` }
    : { priority: "P1", text: `Should this be part of the project: ${quoted(line)}?` };
}

/** Whether a line belongs in the question about all of them. A made-up price or date does not: a client could take it for an offer. */
export const isForAll = (line: Asked & Pick<AuditLine, "figured">): boolean => !line.figured && questionFor(line) !== null;

/** One question about all of them. Nobody answers ten questions about things they never asked for. */
export function questionForAll(lines: Array<Asked & Pick<AuditLine, "figured">>): AddedQuestion | null {
  const open = lines.filter(isForAll);
  if (open.length < 2) return open.length === 1 ? questionFor(open[0]) : null;
  const names = open.map(quoted);
  return { priority: "P1", text: `These points are in our draft and not in your message: ${names.slice(0, -1).join(", ")} and ${names.at(-1)}. Which of them are right?` };
}

export const asksAbout = (question: string, line: Pick<AuditLine, "text">): boolean => question.includes(quoted(line));

/** Something to paste into any other AI, with the client's private details hidden first. */
export const briefPrompt = (message: string, pii: { on: boolean; names: string[] }): string =>
  `Write a short project brief from this client message. Use these headings: Deliverables, Features, Content, Timeline, Responsibilities, Limits, Definition of done.\n\n${pii.on ? maskPII(message, pii.names).masked : message}`;
