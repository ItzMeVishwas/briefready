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
