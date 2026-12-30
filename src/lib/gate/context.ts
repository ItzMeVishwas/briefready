import type { Span } from "../schema";
import { isBareDate, isMilestone } from "./dates";
import { sentenceEnd, sentenceStart } from "./sentences";

/** Longer than this and a line stops being a point in a brief. */
const LONGEST = 140;

/** "A week before that", "can't move it": what it is about stands somewhere else in the sentence. */
const POINTS_ELSEWHERE = /(?:^|\s)(?:that|those|these|then|both|them|it)$/i;
/** "Super slow" says what is wrong, but not what is wrong with. */
const ONLY_A_FAULT =
  /^(?:(?:is|are|has been|been|super|very|really|so|too|extremely|pretty|quite|a bit|kind of)\s+)*(?:slow|slowly|broken|down|buggy|outdated|dated|ugly|old|hacked|confusing|clunky|laggy|not working|faster|quicker|easier|simpler|cleaner|lighter)(?: (?:on|in|for) [\p{L}]+(?: [\p{L}]+)?)?$/iu;
/** "Make them scroll", "something warmer": short, and about a thing named just before. */
const NAMES_NOTHING = /^(?=\S+(?: \S+){0,3}$)(?:.*\b(?:them|those)\b|something |anything )/i;
/** "Content will be provided" leaves out by whom. */
const BY_WHOM = /\b(?:provided|supplied|written|handled|approved|sent|taken|made|managed|hosted)$/i;
/** "Cheap" in "not like those cheap ones" is no wish for a low price. */
const COMPARED = /\bnot like (?:those|these|the|other|some|your)(?: [\p{L}-]+){1,3}/giu;
const CLAUSE = /[,;\n]|\s(?:and|but|so|because|when|where)\s/gi;
/** "Our designer will provide the files by April 1" is a statement about somebody. "Send the draft by March 3" is not. */
const STATEMENT = /^\s*(?:the|our|my|we|i|you|he|she|they|it|getting)(?:\b|['\u2019])/i;
const LIST_MARK = /^\s*(?:(?:[-*\u2022\u2013]|\d+[.)])\s+)?(?:(?:and|but|also|so),?\s+)?/i;
/** "By next week" beside "my sister will send the pics" is the day the pics arrive. */
const LOOSE_DATE = /^(?:by |before |in |around )?(?:(?:next|this) (?:week|weekend|month)|tomorrow|soon|(?:the )?(?:end|start|beginning|middle) of (?:the )?[\p{L}]+)$/iu;
/** "My sister will send photos and text by this weekend": the whole sentence is about the material, up to the day it comes. */
const SUPPLIES = /^\s*(?:the|our|my|we|i|he|she|they)\b[^.!?\n]*?\b(?:send|share|provide|supply|upload|hand over|give you)s?\b(?![^.!?\n]*\b(?:launch|live|ready|finish|deadline|due|deliver|need|want)\b)/i;
/** "I both need to approve" out of "My co-founder and I both need to approve". */
const HALF_A_PAIR = /\band\s+$/i;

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

  if (POINTS_ELSEWHERE.test(quote) || /\b(?:them|those)\b/i.test(quote) && NAMES_NOTHING.test(quote)) return fits(sentence);

  const breaks = Array.from(text.slice(...sentence).matchAll(CLAUSE), (m) => [sentence[0] + m.index, sentence[0] + m.index + m[0].length]);
  const clauseStart = breaks.filter(([, e]) => e <= start).at(-1)?.[1] ?? sentence[0];
  const clauseEnd = breaks.find(([s]) => s >= end)?.[0] ?? sentence[1];
  if (/^(?:i|me|we)\b/i.test(quote) && HALF_A_PAIR.test(text.slice(sentence[0], start)) && /\b(?:both|together)\b/i.test(quote)) return fits(sentence);
  if (ONLY_A_FAULT.test(quote) || NAMES_NOTHING.test(quote)) return fits([clauseStart, clauseEnd]);
  if (BY_WHOM.test(quote) && /^\s+by\s/i.test(text.slice(end))) return fits([start, clauseEnd]);
  if (/^until\b/i.test(quote)) return fits([clauseStart, end]);
  if ((isBareDate(quote) || LOOSE_DATE.test(quote)) && isMilestone(text, span) && STATEMENT.test(text.slice(clauseStart))) {
    return fits([clauseStart, end + (text.slice(end).match(/^,? (?:next year|this year|20\d\d)\b/i)?.[0].length ?? 0)]);
  }

  if ((isBareDate(quote) || LOOSE_DATE.test(quote)) && SUPPLIES.test(text.slice(sentence[0], start))) return fits([sentence[0], end]);

  for (const m of text.slice(...sentence).matchAll(COMPARED)) {
    const from = sentence[0] + m.index;
    if (from <= start && from + m[0].length >= end) return fits([from, from + m[0].length]);
  }
  return span;
}
