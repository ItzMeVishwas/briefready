import type { Span } from "../schema";
import { isBareDate, isMilestone } from "./dates";
import { sentenceEnd, sentenceStart } from "./sentences";

/** Longer than this and a line stops being a point in a brief. */
const LONGEST = 140;

/** "A week before that", "can't move it": what it is about stands somewhere else in the sentence. */
const POINTS_ELSEWHERE = /(?:^|\s)(?:that|those|these|then|both|them|it)$/i;
/** "Super slow" says what is wrong, but not what is wrong with. */
const ONLY_A_FAULT =
  /^(?:(?:is|are|has been|been|super|very|really|so|too|extremely|pretty|quite|a bit|kind of)\s+)*(?:slow|slowly|broken|down|buggy|outdated|dated|ugly|old|hacked|confusing|clunky|laggy|not working)$/i;
/** "Cheap" in "not like those cheap ones" is no wish for a low price. */
const COMPARED = /\bnot like (?:those|these|the|other|some|your)(?: [\p{L}-]+){1,3}/giu;
const CLAUSE = /[,;\n]|\s(?:and|but|so|because)\s/gi;
/** "Our designer will provide the files by April 1" is a statement about somebody. "Send the draft by March 3" is not. */
const STATEMENT = /^\s*(?:the|our|my|we|i|you|he|she|they|it)(?:\b|['\u2019])/i;
const LIST_MARK = /^\s*(?:(?:[-*\u2022\u2013]|\d+[.)])\s+)?/;

const trim = (text: string, [start, end]: Span): Span => {
  const words = text.slice(start, end);
  return [start + words.match(LIST_MARK)![0].length, start + words.trimEnd().length];
};

/**
 * A line in a brief is read without the message beside it. When the quoted words only make sense together with
 * the words around them, this returns the wider stretch. It is still copied letter for letter from the message,
 * and the gate checks all of it, so a wider quote can only make the verdict stricter.
 */
export function inContext(text: string, span: Span): Span {
  const [start, end] = span;
  const quote = text.slice(start, end);
  const sentence: Span = [sentenceStart(text, start), sentenceEnd(text, end)];
  const fits = (wider: Span): Span => {
    const [from, to] = trim(text, wider);
    return from <= start && to >= end && to - from <= LONGEST ? [from, to] : span;
  };

  if (POINTS_ELSEWHERE.test(quote)) return fits(sentence);

  const breaks = Array.from(text.slice(...sentence).matchAll(CLAUSE), (m) => [sentence[0] + m.index, sentence[0] + m.index + m[0].length]);
  const clauseStart = breaks.filter(([, e]) => e <= start).at(-1)?.[1] ?? sentence[0];
  if (ONLY_A_FAULT.test(quote)) return fits([clauseStart, breaks.find(([s]) => s >= end)?.[0] ?? sentence[1]]);
  if (isBareDate(quote) && isMilestone(text, span) && STATEMENT.test(text.slice(clauseStart))) return fits([clauseStart, end]);

  for (const m of text.slice(...sentence).matchAll(COMPARED)) {
    const from = sentence[0] + m.index;
    if (from <= start && from + m[0].length >= end) return fits([from, from + m[0].length]);
  }
  return span;
}
