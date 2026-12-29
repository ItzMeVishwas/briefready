import type { Span } from "../schema";
import { matchSpans, normalizeText } from "./normalize";
import { sentenceEnd, sentenceStart } from "./sentences";

export const NEGATION_WINDOW = 35;

/** Longer cues first. Lookaheads skip idioms that are not exclusions ("no later than", "don't forget", "no rush"). */
const CUES = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    [
      "(?:don'?t|do not)(?! forget| rush)",
      "doesn'?t", "does not", "won'?t", "will not",
      "no(?! (?:later|more|less|fewer|longer) than| problem|-code| (?:need to )?rush| hurry)",
      "not(?! (?:forget|only|just|later than|more than|less than|urgent|in a (?:rush|hurry)))",
      "(?:should|would|could|must|need|is|are|was|were|did)n'?t(?! (?:\\w+ )?more than)",
      "(?:can'?t|cannot)(?! (?:wait|spend|pay|go)(?![\\p{L}])| (?:\\w+ )?more than)",
      "remov(?:e|es|ed|ing)", "get(?:ting)? rid of", "tak(?:e|en|ing) (?:out|off|down)", "scrap(?:ped)?", "ditch(?:ed|ing)?", "omit(?:ted)?",
      "drop(?:ped)?(?![- ]?(?:down|off|us|me|in|by|ship)(?![\\p{L}]))",
      "(?<!(?:don'?t|do not|never|not) )forget(?: about)?", "delet(?:e|ing)", "kill(?: off)?", "bin(?= (?:the|that|our))",
      "cut(?:ting)?(?= (?:out|the|our|that)(?! (?:price|cost|budget|time|fee)))",
      "hold(?:ing)? off", "hardly", "hates?", "stop(?:ped|ping)? (?:using|doing|running|sending)",
      "steer clear of", "stay away from", "do without", "nothing (?:[\\p{L}-]+ )?like",
      "(?:keep|kept|leav(?:e|ing)|left) (?:[\\p{L}-]+ ){1,4}out", "(?:want|like) (?:[\\p{L}-]+ ){1,4}gone",
      "without", "skip(?:ping)?", "exclud(?:e|es|ed|ing)", "avoid(?:ing)?",
      "never", "except", "out of scope", "leave out", "instead of", "rather than", "neither", "nor",
    ].join("|") +
    ")(?![\\p{L}\\p{N}])",
  "u",
);

const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+\S/;

/** What may follow a cue before its list starts: "don't include a blog, ...", "we don't want a blog, ...". */
const OPENING_VERB = /^\s*(?:(?:sure|if|whether|that|we|i|need|offer|sell|want|require|include|add|make|build|have|use|put|do|be|to|really|even|any)\b\s*)+/;
const JOINS = /[,/&]|\b(?:and|or|nor)\b/;
/** Words that start a new thought, so the list of things to leave out is over. */
const NEW_THOUGHT =
  /\b(?:but|we|i|you|it|they|needs?|wants?|please|pls|just|only|instead|then|so|also|include|add|make|build|give|show|use|keep|launch|is|are|should|will|would|must|can|worry|mind|rush|hurry|problem|issue)\b/;

/** Words after a cue that point back at what came before it: "a blog, not needed", "a blog, not for now". */
const POINTS_BACK =
  "(?:the|our|my|your|usual|same|needed|required|necessary|now|yet|for|on|in|at|to|of|that|this|those|these|it|them|something|anything|until|important|essential|part|sure|priority)";
const THING =
  "(?:websites?|sites?|apps?|blogs?|shops?|stores?|pages?|forms?|newsletters?|galler(?:y|ies)|forums?|chat|log-?in|payments?|gateway|logos?|maps?|dashboard|calendar|buttons?|system|checkout|booking|videos?|photos?|testimonials|reviews)";
/**
 * The cue follows "but" and names something else: "a gallery but no blog". After a mere comma the guard stays
 * cautious and asks, because "a gallery, no blog" is too easily misread.
 */
const NEW_CLAUSE = /\bbut\s+(?:(?:please|we|i)\s+)*$/;
const OWN_OBJECT = new RegExp(
  `^\\s+(?:(?:add|include|build|make|want|need|have|use)(?:ing)?\\s+)?(?:(?:an?|any)\\s+)?(?:(?!${POINTS_BACK}\\b)[\\p{L}-]+\\s+){0,2}${THING}\\b`,
  "u",
);
/** "No blog, but please add a contact form": the client has turned to what they do want. */
const BUT_WANTED = /\bbut\s+(?:(?:please|we|i|do|would|definitely|really|also|still)\s+)*(?:add|include|need|want|like)\b(?!.*\b(?:maybe|perhaps|possibly)\b)/;

export interface NegationTrigger {
  /** The wording that set off the guard, as offsets into the message. */
  cue: Span;
  /** Characters between the cue and the quote. 0 when the quote contains it. */
  distance: number;
  where: "before" | "after" | "inside";
}

export interface NegationGuard {
  isNegated(span: Span): boolean;
  /** The nearest wording that rules this text out, or null when nothing does. */
  trigger(span: Span): NegationTrigger | null;
}

export function createNegationGuard(text: string, reach = NEGATION_WINDOW): NegationGuard {
  const cues = matchSpans(normalizeText(text), CUES);
  const cuesIn = (from: number, to: number) => cues.filter(([s, e]) => s < to && e > from);
  const excludedLists = findExcludedLists(text, cuesIn);

  /** Whether the quote is a later entry in the list this cue opens, however long the list is. */
  const listReaches = ([, cueEnd]: Span, start: number) => {
    if (cueEnd > start || sentenceStart(text, start) > cueEnd) return false;
    const between = normalizeText(text.slice(cueEnd, start)).norm.replace(OPENING_VERB, "");
    return JOINS.test(between) && !NEW_THOUGHT.test(between);
  };

  /** Whether a nearby cue is plainly about something other than this quote. Any doubt keeps the flag. */
  const isAboutSomethingElse = ([cueStart, cueEnd]: Span, [start, end]: Span) => {
    if (cueEnd <= start) return BUT_WANTED.test(normalizeText(text.slice(cueEnd, start)).norm);
    if (cueStart < end) return false;
    const opensClause = NEW_CLAUSE.test(normalizeText(text.slice(end, cueStart)).norm) || /^without$/i.test(text.slice(cueStart, cueEnd));
    return opensClause && OWN_OBJECT.test(normalizeText(text.slice(cueEnd, sentenceEnd(text, cueEnd))).norm);
  };

  const trigger = ([start, end]: Span): NegationTrigger | null => {
    const from = Math.max(start - reach, sentenceStart(text, start));
    const to = Math.min(end + reach, sentenceEnd(text, end));
    const headings = excludedLists.filter(({ item: [s, e] }) => start >= s && end <= e).map(({ cue }) => cue);
    const near = cuesIn(from, to).filter((cue) => !isAboutSomethingElse(cue, [start, end]));
    const found = [...near, ...cues.filter((cue) => listReaches(cue, start)), ...headings].map((cue): NegationTrigger => {
      if (cue[1] <= start) return { cue, distance: start - cue[1], where: "before" };
      if (cue[0] >= end) return { cue, distance: cue[0] - end, where: "after" };
      return { cue, distance: 0, where: "inside" };
    });
    return found.length === 0 ? null : found.reduce((best, next) => (next.distance < best.distance ? next : best));
  };

  return { trigger, isNegated: (span) => trigger(span) !== null };
}

/** Bullets under a heading such as "Don't include:" inherit its negation. */
function findExcludedLists(text: string, cuesIn: (from: number, to: number) => Span[]): Array<{ item: Span; cue: Span }> {
  const ranges: Array<{ item: Span; cue: Span }> = [];
  let offset = 0;
  let cue: Span | undefined;
  for (const line of text.split("\n")) {
    const end = offset + line.length;
    if (line.trim()) {
      if (BULLET.test(line)) {
        if (cue) ranges.push({ item: [offset, end], cue });
      } else {
        cue = line.trimEnd().endsWith(":") ? cuesIn(offset, end)[0] : undefined;
      }
    }
    offset = end + 1;
  }
  return ranges;
}
