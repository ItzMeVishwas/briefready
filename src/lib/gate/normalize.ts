/**
 * Text normalised for matching, with a map back to the original string.
 * `starts[i]` / `ends[i]` give the original range that produced normalised character i,
 * so a match can always be reported in real offsets.
 */
export interface NormalizedText {
  norm: string;
  starts: number[];
  ends: number[];
}

const SINGLE_QUOTES = /[\u2018\u2019\u201A\u201B\u2032\u02BC\uFF07`\u00B4]/;
const DOUBLE_QUOTES = /[\u201C\u201D\u201E\u201F\u2033\uFF02\u00AB\u00BB]/;
const DASHES = /[\u2010-\u2015\u2212]/;
const INVISIBLE = /[\u200B\u2060\u00AD]/;

/** Plain typing on one line. Every character stands for itself, so there is nothing to look up. */
const PLAIN = /^[ -_a-~]*$/;
const PLAIN_LINES = /^[\t\n\r -_a-~]*$/;

export function normalizeText(text: string): NormalizedText {
  if (PLAIN.test(text) && !text.includes("  ")) {
    return { norm: text.toLowerCase(), starts: Array.from(text, (_, i) => i), ends: Array.from(text, (_, i) => i + 1) };
  }
  let norm = "";
  const starts: number[] = [];
  const ends: number[] = [];

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (INVISIBLE.test(ch)) continue;

    if (/\s/.test(ch)) {
      if (norm.endsWith(" ")) {
        ends[ends.length - 1] = i + 1;
        continue;
      }
      norm += " ";
      starts.push(i);
      ends.push(i + 1);
      continue;
    }

    let out = ch.toLowerCase();
    if (SINGLE_QUOTES.test(ch)) out = "'";
    else if (DOUBLE_QUOTES.test(ch)) out = '"';
    else if (DASHES.test(ch)) out = "-";
    else if (ch === "\u2026") out = "...";

    // One original character may become several (e.g. "İ"), so map each one back.
    for (const c of out) {
      norm += c;
      starts.push(i);
      ends.push(i + 1);
    }
  }
  return { norm, starts, ends };
}

/** Only the normalised words, for a pattern that needs no offsets. */
export const normal = (text: string): string => (PLAIN_LINES.test(text) ? text.replace(/\s+/g, " ").toLowerCase() : normalizeText(text).norm);

/** All regex matches on the normalised text, reported as original offsets. */
export function matchSpans(text: NormalizedText, pattern: RegExp): Array<[number, number]> {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return Array.from(text.norm.matchAll(new RegExp(pattern.source, flags)))
    .filter((m) => m[0].length > 0)
    .map((m) => [text.starts[m.index], text.ends[m.index + m[0].length - 1]]);
}
