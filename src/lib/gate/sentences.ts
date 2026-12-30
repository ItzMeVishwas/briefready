/**
 * A sentence ends at ".", "!", "?" or a newline. A dot inside a token such as
 * "salon.com" or "3.5" is not an ending, otherwise it would hide a nearby negation.
 */
export function isSentenceBoundary(text: string, i: number): boolean {
  const ch = text[i];
  if (ch === "!" || ch === "?" || ch === "\n") return true;
  if (ch !== ".") return false;
  return !(/[\p{L}\p{N}]/u.test(text[i - 1] ?? "") && /[\p{Ll}\p{N}]/u.test(text[i + 1] ?? ""));
}

/**
 * Some people never use a full stop. Beyond this many characters, words say nothing about each other any more, and
 * looking further would let one long line keep the server busy.
 */
const FAR = 400;

/** Where the sentence around a place starts, or a point far enough before it. */
export const nearStart = (text: string, from: number) => sentenceStart(text, from, Math.max(0, from - FAR));
export const nearEnd = (text: string, from: number) => sentenceEnd(text, from, Math.min(text.length, from + FAR));
/** The last words before a place, for a pattern that looks back from it. */
export const wordsBefore = (text: string, at: number) => text.slice(Math.max(0, at - FAR), at);

export function sentenceStart(text: string, from: number, first = 0): number {
  let i = from;
  while (i > first && !isSentenceBoundary(text, i - 1)) i--;
  return i;
}

export function sentenceEnd(text: string, from: number, last = text.length): number {
  let i = from;
  while (i < last && !isSentenceBoundary(text, i)) i++;
  return i;
}
