import type { DimensionId } from "../dimensions";
import { findQuoteSpans, hasSubstance } from "../gate/verifier";
import { scanAmbiguity } from "../scanner/ambiguity";
import { normalizeText } from "../gate/normalize";
import type { Proposal, Span } from "../schema";
import { rulesOnly } from "./rulesOnly";

/**
 * Reads what is asked for by the shape of the sentence, for the rare time no AI can be reached. The plain rules know
 * only common words such as "website" or "booking form". This also catches "edit 8 videos a month" and lists of wishes.
 * Like a model it only proposes, and every phrase goes through the same gate.
 */
const STOP = "(?=\\s+(?:for (?:my|our|the|a|an)|so|because|since|that|which|who|by (?:the |next |end |\\d|mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\\p{L}\\d]*|before|until|when|if|but|as|at the|each around|please|asap)(?![\\p{L}])|[.!?;:\\n]|$)";
const JOB = new RegExp(
  `(?<![\\p{L}])((?:automate|edit|write|translate|redesign(?! (?:for|of|by)(?![\\p{L}]))|rebuild|record|illustrate|integrate|migrate|animate|proofread|photograph)\\s+[^.!?;:,\\n]{3,70}?)(?:${STOP}|(?=,))`,
  "giu",
);
const WISHES = new RegExp(
  "(?<![\\p{L}])(?:(?:it |that |which |users? |customers? |visitors? |people |we )?(?:should|must|has to|needs to)(?: be able to)?(?: be able to)?|be able to|(?:that|which) (?:shows?|lets? \\p{L}+)|(?:we |i )?(?:need|want|require)(?!\\s+(?:to\\s+(?!have|add|include|get|offer)|you|it|this|that))|has to have|should have|along with)" +
    `\\s+([^.!?;:\\n]{3,160}?)${STOP}`,
  "giu",
);
const HEADING = /\b(?:need|want|include|includes|features?|pages?|scope|requirements?|deliverables|looking for|must have|should have)\b[^\n]{0,30}:\s*$/i;
const REFUSED = /(?:n['\u2019]?t|\bnot|\bno|\bwithout|\bexclud\w*|\bskip)\b/i;
const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;
const JOINT = /\s*,\s*(?:and\s+)?|\s+(?:and|plus|with)\s+|\s*[&+]\s*/gi;
const OPENING = /^(?:(?:an?|the|some|any|also|to|you to|someone to|new|be|have|get|add|include|offer)\s+)+/i;
/** The start of another sentence, a person or a judgement. None of these is a thing to build. */
const NOT_A_THING = /^(?:i|we|you|it|they|he|she|this|that|these|those|them|him|her|us|me|my|our|your|is|are|was|just|only|only if|as|live|done|ready|fast|help|someone|somebody|work|know|look|make|keep|go|open|load|feel|running)\b/i;

const THINGS: DimensionId[] = ["deliverables", "features", "content"];
const overlaps = ([a, b]: Span, [c, d]: Span) => a < d && b > c;

function pieces(text: string, [start, end]: Span): Span[] {
  const words = text.slice(start, end);
  const cuts = [0, ...Array.from(words.matchAll(JOINT)).flatMap((m) => [m.index, m.index + m[0].length]), words.length];
  return Array.from({ length: cuts.length / 2 }, (_, i): Span => {
    const raw = words.slice(cuts[2 * i], cuts[2 * i + 1]);
    const skip = raw.match(OPENING)?.[0].length ?? 0;
    const phrase = raw.slice(skip).replace(/\s+for each(?: one)?$/i, "").trimEnd();
    const from = start + cuts[2 * i] + skip;
    return [from, from + phrase.length];
  });
}

export function withoutModel(text: string): Proposal[] {
  const known = rulesOnly(text).map((proposal) => ({ proposal, spans: findQuoteSpans(text, proposal.sourceQuote!) }));
  const added: Array<{ dimension: DimensionId; span: Span }> = [];
  const swallowed = new Set<Proposal>();
  const add = (dimension: DimensionId, span: Span) => {
    const phrase = text.slice(...span);
    if (phrase.split(/\s+/).length > 9 || phrase.length < 3 || NOT_A_THING.test(phrase) || !hasSubstance(normalizeText(phrase).norm)) return;
    if (added.some((o) => overlaps(o.span, span))) return;
    // "Track them live on a map" says more than "map". With two known things inside, it is a list, and the rules have read it.
    const touching = known.filter(({ spans }) => spans.some((s) => overlaps(s, span)));
    const [only] = touching;
    if (new Set(touching.map(({ proposal }) => proposal.sourceQuote!.toLowerCase())).size > 1 || (only && !(THINGS.includes(only.proposal.dimension) && only.spans.some((s) => span[0] <= s[0] && span[1] >= s[1] && s[1] - s[0] < span[1] - span[0])))) return;
    if (only && scanAmbiguity(phrase).length > 0) return;
    const inside = only?.spans.every((s) => overlaps(s, span));
    if (dimension === "deliverables" || inside) for (const { proposal } of touching) swallowed.add(proposal);
    added.push({ dimension: inside && only.proposal.dimension === "deliverables" ? "deliverables" : dimension, span });
  };

  for (const m of text.matchAll(JOB)) {
    const start = m.index + m[0].indexOf(m[1]);
    add("deliverables", [start, start + m[1].trimEnd().length]);
  }
  let heading = false;
  let offset = 0;
  for (const line of text.split("\n")) {
    const mark = line.match(BULLET);
    if (mark && heading) add("features", [offset + mark[0].length, offset + line.trimEnd().length]);
    else if (line.trim() && !mark) heading = HEADING.test(line) && !REFUSED.test(line);
    offset += line.length + 1;
  }
  for (const m of text.matchAll(WISHES)) {
    const start = m.index + m[0].length - m[1].length;
    const wishes = pieces(text, [start, start + m[1].length]);
    // "Payments should go through Stripe and PayPal" is a sentence, not a list.
    if (!NOT_A_THING.test(text.slice(...wishes[0]))) for (const span of wishes) add("features", span);
  }

  return [
    ...known.map(({ proposal }) => proposal).filter((p) => !swallowed.has(p)),
    ...added.map(({ dimension, span }): Proposal => {
      const quote = text.slice(...span);
      return { dimension, claim: quote, status: "Confirmed", sourceQuote: quote };
    }),
  ];
}
