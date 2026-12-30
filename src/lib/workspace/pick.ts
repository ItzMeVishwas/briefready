import { normalizeText } from "../gate/normalize";
import { sentenceEnd } from "../gate/sentences";
import { hasSubstance } from "../gate/verifier";
import type { Replacement } from "../pii/masker";
import { suggestNames } from "../pii/suggest-names";
import type { ReviewItem, Span } from "../schema";

const WORD = /[\p{L}\p{M}\p{N}]/u;

/** Turns a rough selection into whole words, or null when there is nothing in it worth filing. */
export function snapSpan(text: string, [from, to]: Span, details: Replacement[]): Span | null {
  let start = Math.max(0, Math.min(from, to));
  let end = Math.min(text.length, Math.max(from, to));
  while (start < end && !WORD.test(text[start])) start++;
  while (end > start && !WORD.test(text[end - 1])) end--;
  if (start === end) return null;
  while (start > 0 && WORD.test(text[start - 1])) start--;
  while (end < text.length && WORD.test(text[end])) end++;
  // A personal detail is shown as one token, so it is taken whole or not at all.
  for (const d of details) {
    if (d.start < end && d.end > start) {
      start = Math.min(start, d.start);
      end = Math.max(end, d.end);
    }
  }
  return hasSubstance(normalizeText(text.slice(start, end)).norm) ? [start, end] : null;
}

const COURTESY = /^(?:hi|hey|hello|dear|good (?:morning|afternoon|evening)|thanks|thank you|many thanks|regards|best|cheers|kind regards|best regards|warm regards|sincerely)\b[^.!?\n]{0,30}[.!?,]*$/i;

/** Sentences of the message that no review item quotes, so nothing the client wrote is dropped without a word. */
export function unusedSentences(text: string, items: Array<Pick<ReviewItem, "span">>): Span[] {
  const unused: Span[] = [];
  const names = suggestNames(text, []);
  for (let at = 0; at < text.length; ) {
    const stop = sentenceEnd(text, at);
    const end = Math.min(text.length, stop + (text[stop] === "\n" ? 0 : 1));
    const start = at + (text.slice(at, end).length - text.slice(at, end).trimStart().length);
    const sentence = text.slice(start, end).trimEnd();
    const quoted = items.some(({ span }) => span && span[0] < start + sentence.length && span[1] > start);
    if (sentence && !quoted && !COURTESY.test(sentence) && !names.includes(sentence.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")) && hasSubstance(normalizeText(sentence).norm)) unused.push([start, start + sentence.length]);
    at = stop + 1;
  }
  return unused;
}

/** What must not get lost, however little of the sentence was used: figures, amounts, file formats and web addresses. */
const DETAIL =
  /\d|(?<![\p{L}])(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|fifty|hundred|dozen|twice)(?![\p{L}])|(?<![\p{L}])(?:svg|png|jpe?g|pdf|psd|eps|mp[34]|wav|docx?|xlsx?|csv|ios|android|gst|gdpr|wcag)(?![\p{L}])|(?<![\p{L}@.])[\p{L}\d-]+\.(?:com|org|net|in|io|co|app|dev|shop)(?![\p{L}])/iu;
/** Where one thought in a sentence ends and the next begins. A comma inside "2,500" is no such place. */
const CLAUSES = /[;()\n]|,(?!\d)|\s[-\u2013\u2014]\s|:\s/g;
/** Small words at either end say nothing without the quote they stood next to. */
const LOOSE = "and|or|but|with|for|in|on|at|by|to|of|the|a|an|is|are|it|we|i|our|my|so|also|please|that|which|as|from|need|needs|want|wants|i|have|has";
const HEAD = new RegExp(`^(?:[^\\p{L}\\p{N}$\\u20b9\\u20ac\\u00a3]+|(?:${LOOSE})(?![\\p{L}\\p{N}]))+`, "iu");
const TAIL = new RegExp(`(?:[^\\p{L}\\p{N}%]+|(?<![\\p{L}\\p{N}])(?:${LOOSE}))+$`, "iu");

/**
 * Details in sentences that are only partly quoted. "Logo, 3 concepts, 2 revisions" with just the logo quoted would
 * otherwise look used, and the rest would be gone without a word.
 */
export function unusedDetails(text: string, items: Array<Pick<ReviewItem, "span">>, details: Replacement[]): Span[] {
  const whole = unusedSentences(text, items);
  const taken = [...items.flatMap(({ span }) => (span ? [span] : [])), ...whole, ...details.map((d): Span => [d.start, d.end])].sort((a, b) => a[0] - b[0]);
  const found: Span[] = [];
  const keep = (from: number, to: number) => {
    const piece = text.slice(from, to);
    const start = from + (piece.match(HEAD)?.[0].length ?? 0);
    const end = Math.max(start, to - (text.slice(start, to).match(TAIL)?.[0].length ?? 0));
    if (DETAIL.test(text.slice(start, end)) && hasSubstance(normalizeText(text.slice(start, end)).norm)) found.push([start, end]);
  };
  const between = (from: number, to: number) => {
    let at = from;
    for (const cut of text.slice(from, to).matchAll(CLAUSES)) {
      keep(at, from + cut.index);
      at = from + cut.index + cut[0].length;
    }
    keep(at, to);
  };
  for (let at = 0; at < text.length; ) {
    const stop = Math.min(text.length, sentenceEnd(text, at) + 1);
    let from = at;
    for (const [start, end] of taken) {
      if (end <= from || start >= stop) continue;
      if (start > from) between(from, start);
      from = Math.max(from, end);
    }
    if (from < stop) between(from, stop);
    at = stop;
  }
  return found;
}

/** Everything the client wrote that the review does not use, in the order of the message. */
export const unusedParts = (text: string, items: Array<Pick<ReviewItem, "span">>, details: Replacement[]): Span[] =>
  [...unusedSentences(text, items), ...unusedDetails(text, items, details)].sort((a, b) => a[0] - b[0]);
