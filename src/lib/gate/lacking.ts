import type { Span } from "../schema";
import { sentenceStart } from "./sentences";

/** What a client brings to a job, or says they cannot bring yet. */
const MATERIAL =
  "(?:photos?|pics|pictures?|images?|logos?|texts?|content|copy|videos?|footage|branding|brand (?:guide(?:lines?)?|book|colou?rs?)|domain(?: name)?|hosting|illustrations?|icons?|testimonials?|descriptions?|artwork|voice[ -]?overs?|music|recordings?|scripts?)";
const ONLINE = "(?:websites?|web ?sites?|sites?|web ?pages?|apps?|online (?:shop|store|presence)|web ?shop|portfolio|booking system)";
const OWNED = `(?:${MATERIAL}|${ONLINE})`;
const DESCRIBED = "(?:(?:good|real|proper|professional|nice|decent|new|current|recent|own|finished|final|product|food|team|high[- ]quality|mobile|android|iphone|ios) ){0,2}";
const OWNER = "(?<![\\p{L}])(?:i|we|they)";
/** "We have no photos please" is an order. */
const ENDS = "(?![\\p{L}])(?! (?:please|pls|allowed)(?![\\p{L}]))";
const thing = (words: string) => `(?<thing>${DESCRIBED}${words})${ENDS}`;

const PATTERNS = [
  // "We have no photos", "I still have no logo"
  `${OWNER}(?: (?:still|currently|also|really))? have(?: got)? (?<cue>no) ${thing(OWNED)}`,
  `${OWNER}['\\u2019]ve got (?<cue>no) ${thing(OWNED)}`,
  // "I don't have a logo", "we haven't got any product photos"
  `(?:${OWNER} |(?:^|(?<=[.!?\\n,]\\s*)))(?:(?:still|currently|really) )?(?<cue>don['\\u2019]?t|do not|haven['\\u2019]?t|have not) (?:(?:actually|currently|yet|really) )?(?:have|got) (?:(?:an?|any|the|our|my|many|much) ){0,2}${thing(OWNED)}`,
  // "It has no booking form", "our site has no blog". "The new site has no blog" is a plan, so it does not count.
  `(?<![\\p{L}])(?:it|which|(?:our|my) (?:(?:current|old|existing) )?${ONLINE}) (?:(?:still|currently) )?has (?<cue>no) (?<thing>[\\p{L}-]+(?: [\\p{L}-]+)?)(?![\\p{L}])`,
  // "No photos yet"
  `(?<![\\p{L}])(?<cue>no) (?<thing>${DESCRIBED}${MATERIAL}) yet(?![\\p{L}])`,
  // "Our photos aren't ready yet", "The logo is ready, photos are not"
  `(?<![\\p{L}])(?<thing>${DESCRIBED}${MATERIAL}) (?:(?:is|are) (?<cue>not)|(?<cue2>(?:is|are)n['\\u2019]?t)) (?:yet )?(?:ready|done|finished|there|available|complete)(?![\\p{L}])`,
  `(?<=(?<![\\p{L}])(?:ready|done|finished|there|available)[^.!?\\n]{0,40})(?<![\\p{L}])(?<thing>${DESCRIBED}${MATERIAL}) (?:(?:is|are) (?<cue>not)|(?<cue2>(?:is|are)n['\\u2019]?t))(?: yet)?(?=\\s*(?:[.,;!?\\n]|$))`,
  // "Photos nahi hai" says there are none. "Photos nahi chahiye" says they are not wanted.
  `(?<![\\p{L}])(?<thing>${DESCRIBED}${MATERIAL}) (?<cue>nahi|nahin|nhi) (?:hai|hain)(?![\\p{L}])`,
].map((source) => new RegExp(source, "dgiu"));

/** "We already have a logo and brand colours, but no photos": the same "have" governs both halves. "No photos of staff" says what to leave out. */
const GOVERNED = new RegExp(`(?<![\\p{L}])(?<cue>no) ${thing(OWNED)}(?! (?:of|with|from|on|in)(?![\\p{L}]))`, "dgiu");
const THEY_HAVE = /(?<![\p{L}])(?:i|we|they)(?:['\u2019]ve| (?:(?:already|do|also|still) )?(?:have|got))(?![\p{L}])(?! to )([^.!?\n]*)$/iu;
const JOINED = /(?:,|;|\bbut|\band)\s*(?:but )?(?:still )?$/i;
/** "We have a site, please add no photos" has gone on to what they want. */
const WANTS = /(?<![\p{L}])(?:needs?|want|like|love|add|include|please|pls|should|must|make|build|use)(?![\p{L}])/iu;

/** "A logo, photos or text": the rest of the list is missing too. "And photos are coming" is not part of it. */
const ALSO = new RegExp(`^(?:,? (?:or|and|nor)|,|(?= no )) (?:(?:no|an?|any|the|our) )?(${DESCRIBED}${OWNED})${ENDS}(?! (?:is|are|will|needed|wanted|should|must)(?![\\p{L}]))`, "iu");

export interface Lack {
  /** The "no" or "don't". It refuses neither these things nor anything before it, and still guards what comes after them. */
  cue: Span;
  things: Span[];
  /** From the first of these words to the last. A second "no" in here belongs to the same gap. */
  whole: Span;
}

/** What the client says they do not have. It is a gap in the project, and nothing they turn down. */
export function findLacks(text: string): Lack[] {
  const governed = Array.from(text.matchAll(GOVERNED)).filter((m) => {
    const before = text.slice(sentenceStart(text, m.index), m.index);
    const rest = before.match(THEY_HAVE)?.[1];
    return rest !== undefined && JOINED.test(before) && !WANTS.test(rest);
  });
  return [...PATTERNS.flatMap((pattern) => Array.from(text.matchAll(pattern))), ...governed].map((match) => {
    const at = match.indices!.groups!;
    const cue = (at.cue ?? at.cue2) as Span;
    const things = [at.thing as Span];
    for (let end = things[0][1], next; cue[0] < end && (next = text.slice(end).match(ALSO)); ) {
      const start = end + next[0].length - next[1].length;
      end += next[0].length;
      things.push([start, end]);
    }
    return { cue, things, whole: [Math.min(cue[0], things[0][0]), Math.max(cue[1], things.at(-1)![1])] };
  });
}
