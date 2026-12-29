import type { Span } from "../schema";
import { matchSpans, normalizeText } from "./normalize";
import { sentenceEnd, sentenceStart } from "./sentences";

export const NEGATION_WINDOW = 35;

/** Longer cues first. Lookaheads skip idioms that are not exclusions ("no later than", "don't forget"). */
const CUES = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    [
      "(?:don'?t|do not)(?! forget)",
      "doesn'?t", "does not", "won'?t", "will not",
      "no(?! (?:later|more|less|fewer|longer) than| problem|-code)",
      "not(?! (?:only|just|later than|more than|less than))",
      "without", "skip(?:ping)?", "exclud(?:e|es|ed|ing)", "avoid(?:ing)?",
      "never", "except", "out of scope", "leave out", "instead of", "rather than", "neither", "nor",
    ].join("|") +
    ")(?![\\p{L}\\p{N}])",
  "u",
);

const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+\S/;

export interface NegationGuard {
  isNegated(span: Span): boolean;
}

export function createNegationGuard(text: string): NegationGuard {
  const cues = matchSpans(normalizeText(text), CUES);
  const overlapsCue = (from: number, to: number) => cues.some(([s, e]) => s < to && e > from);
  const excludedLists = findExcludedLists(text, overlapsCue);

  return {
    isNegated([start, end]) {
      const from = Math.max(start - NEGATION_WINDOW, sentenceStart(text, start));
      const to = Math.min(end + NEGATION_WINDOW, sentenceEnd(text, end));
      return overlapsCue(from, to) || excludedLists.some(([s, e]) => start >= s && end <= e);
    },
  };
}

/** Bullets under a heading such as "Don't include:" inherit its negation. */
function findExcludedLists(text: string, overlapsCue: (from: number, to: number) => boolean): Span[] {
  const ranges: Span[] = [];
  let offset = 0;
  let excluding = false;
  for (const line of text.split("\n")) {
    const end = offset + line.length;
    if (line.trim()) {
      if (BULLET.test(line)) {
        if (excluding) ranges.push([offset, end]);
      } else {
        excluding = line.trimEnd().endsWith(":") && overlapsCue(offset, end);
      }
    }
    offset = end + 1;
  }
  return ranges;
}
