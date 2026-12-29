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

export function sentenceStart(text: string, from: number): number {
  let i = from;
  while (i > 0 && !isSentenceBoundary(text, i - 1)) i--;
  return i;
}

export function sentenceEnd(text: string, from: number): number {
  let i = from;
  while (i < text.length && !isSentenceBoundary(text, i)) i++;
  return i;
}
