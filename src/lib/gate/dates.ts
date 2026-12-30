import type { Span } from "../schema";
import { nearEnd, nearStart } from "./sentences";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const MONTH_FIRST = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, "i");
const DAY_FIRST = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}(?![a-z])`, "i");
const NUMERIC = /\b\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}\b/;
const WEEKDAY = /\b(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;

/** A comparable key for the explicit date in a phrase, or null if it has none. */
export function dateKey(phrase: string): { kind: string; value: string } | null {
  const monthFirst = phrase.match(MONTH_FIRST);
  if (monthFirst) return monthDay(monthFirst[1], monthFirst[2]);
  const dayFirst = phrase.match(DAY_FIRST);
  if (dayFirst) return monthDay(dayFirst[2], dayFirst[1]);
  const numeric = phrase.match(NUMERIC);
  if (numeric) return { kind: "numeric", value: numeric[0].replace(/[/.]/g, "-") };
  const weekday = phrase.match(WEEKDAY);
  if (weekday) return { kind: "weekday", value: weekday[1].toLowerCase() };
  return null;
}

/** Nothing but a date and the small words around it, such as "by April 1" or "12-13 June". */
export function isBareDate(phrase: string): boolean {
  return dateKey(phrase) !== null && !/[a-z]{2}/i.test(
    [MONTH_FIRST, DAY_FIRST, NUMERIC, WEEKDAY].reduce((rest, p) => rest.replace(p, " "), phrase).replace(/\b(?:on|by|before|until|till|from|in|the|of|and|to|next|this|\d{4})\b/gi, " "),
  );
}

function monthDay(month: string, day: string) {
  return { kind: "month-day", value: `${MONTHS.indexOf(month.toLowerCase())}-${Number(day)}` };
}

const MILESTONE =
  /\b(?:design|draft|mock-?ups?|wireframes?|content|copy|photos?|start|kick-?off|begin|beta|review|first|phase|test(?:ing)?|meeting|meets?|call|event|conference|festival|wedding|exhibition|expo|fair|workshop|webinar|anniversary|party|married|birthday|files?|assets?|figma|arrives?|send|suppl(?:y|ies)|provides?)\b/i;

/** True when the words around a date describe an interim step, not the launch. */
export function isMilestone(text: string, [start, end]: Span): boolean {
  const before = text.slice(nearStart(text, start), start).split(/[,;.!?\n]|\band\b|\bthen\b/i).pop() ?? "";
  const after = text.slice(end, nearEnd(text, end)).split(/[,;.!?\n]|\band\b|\bthen\b/i)[0];
  return MILESTONE.test(before + text.slice(start, end) + after);
}

/** Every explicit date in the message, apart from weekdays. */
const findDates = (text: string) =>
  [MONTH_FIRST, DAY_FIRST, NUMERIC].flatMap((pattern) =>
    Array.from(text.matchAll(new RegExp(pattern.source, "gi")), (m) => {
      const span: Span = [m.index, m.index + m[0].length];
      return { span, key: dateKey(m[0])! };
    }),
  );

const DATE = `(?:${MONTH_FIRST.source}|${DAY_FIRST.source}|${NUMERIC.source})`;
/** "Finished before 15 March": the finish and its date, close together. */
const DEADLINE = new RegExp(`\\b(?:launch(?:ed)?|(?:go(?:es)? |be )?live|ready|finish(?:ed)?|done|deliver(?:ed)?|complete[d]?|deadline(?: is)?|due)[^.!?,;\\n]{1,20}?${DATE}`, "gi");
export const findDeadlines = (text: string): Span[] => Array.from(text.matchAll(DEADLINE), (m) => [m.index, m.index + m[0].replace(/\.$/, "").length]);

export interface ReplacedDate {
  old: Span;
  now: Span;
}
const MOVED_FROM = /(?<![\p{L}])(?:moved|shifted|changed|pushed|postponed|rescheduled|brought forward)[^.!?\n]{0,20} from (?:the )?$/iu;
const WAS = /(?<![\p{L}])(?:was|were|originally|initially|previously)(?: (?:on|for|planned for|set for|supposed to be)){0,2} (?:the )?$/iu;
/** "It was 10 June but now it's 24 June", "moved from 3 May to 17 May": the first date no longer holds. */
export function findReplacedDates(text: string): ReplacedDate[] {
  const all = findDates(text).map(({ span }) => span).sort((a, b) => a[0] - b[0]);
  return all.flatMap((old, i) => {
    const now = all[i + 1];
    if (!now || nearEnd(text, old[1]) < now[0]) return [];
    const before = text.slice(nearStart(text, old[0]), old[0]);
    const between = text.slice(old[1], now[0]);
    const replaced = (MOVED_FROM.test(before) && /^\s+(?:to|until|till)\s+(?:the )?$/i.test(between)) || (WAS.test(before) && /(?<![\p{L}])now(?![\p{L}])/iu.test(between));
    return replaced ? [{ old, now }] : [];
  });
}

const LAUNCH = /\b(?:launch(?:ed|es|ing)?|live|ready|deadline|finish(?:ed)?|done|complete[d]?|publish(?:ed)?|release[d]?|deliver(?:ed)?|due)\b/i;

/**
 * Every launch date in the message, if they disagree. Read from the message itself,
 * because a model may report only one of them. Weekdays are left out: "open Monday to Friday" is not a clash.
 */
export function findClashingLaunchDates(text: string): Span[] {
  const replaced = findReplacedDates(text);
  const launches = findDates(text).filter(
    ({ span }) =>
      !replaced.some(({ old }) => old[0] === span[0]) && !isMilestone(text, span) && LAUNCH.test(text.slice(nearStart(text, span[0]), nearEnd(text, span[1]))),
  );
  return launches
    .filter((a) => launches.some((b) => a.key.kind === b.key.kind && a.key.value !== b.key.value))
    .map(({ span }) => span)
    .sort((a, b) => a[0] - b[0]);
}
