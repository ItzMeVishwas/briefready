import type { DimensionId } from "../dimensions";
import { findQuoteSpans, hasSubstance } from "../gate/verifier";
import { scanAmbiguity } from "../scanner/ambiguity";
import { normal, normalizeText } from "../gate/normalize";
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
const TOOL = "(?:wix|wordpress|shopify|squarespace|webflow|magento|woocommerce|drupal|joomla|blogger|substack|notion|excel|airtable)";
const PLACE = "(?:checkout|website|site|store|shop|app|form|log-?in|page|menu|cart|search)";
/** "Fix the checkout on our store", "moving from Wix to WordPress": short jobs on something that exists. */
const REPAIR_OR_MOVE = new RegExp(
  `(?<![\\p{L}])(?:(?:fix|repair) (?:the|our|my) (?:[\\p{L}]+ ){0,2}?${PLACE}(?: on (?:the|our|my) [\\p{L}]+)?|mov(?:e|ing) (?:(?:everything|it|all|(?:our|the|my) ${PLACE}) )?(?:over )?from ${TOOL} (?:over )?to ${TOOL})(?![\\p{L}])`,
  "giu",
);
/** "Our school needs a system where teachers mark attendance", "can you make a promo video for our app": the thing itself, without "simple" or "new". */
const TO_MAKE = new RegExp(
  "(?<![\\p{L}])(?:needs?|wants?|build|create|make|design|looking for|like)\\s+(?:(?:us|me)\\s+)?(?:(?:an?|the|some)\\s+)?(?:(?:very|simple|basic|small|new|modern|nice|clean|quick|good|proper|better|cheap|professional|beautiful)\\s+)*" +
    "((?:(?!(?:an?|the|and|or|of|to|for|with|on|in|is|our|my|your|you|we|i|it|this|that|people|help|someone)(?![\\p{L}]))[\\p{L}\\d-]+ ){0,3}?(?:system|platform|portal|tool|software|site|page|video|trailer|tracker|spreadsheet|calculator|flyer|leaflet|poster|banner|presentation|pitch deck|illustrations?|infographic|plugin|extension|invitations?))" +
    "(?=\\s+(?:where|that|which|to|for|so|in|with|from|showing)(?![\\p{L}])|\\s*(?:[.,;!?\\n]|$))",
  "giu",
);
/** "A page where people can see my timetable and pay for a pass" */
const CAN_DO = /(?<![\p{L}])(?:where|so|so that)\s+(?:[\p{L}]+\s+){1,2}can\s+([^.!?;:\n]{3,160}?)(?=,? but\s|\s*(?:[.!?;:\n]|$))/giu;
const WISHES = new RegExp(
  "(?<![\\p{L}])(?:(?:it |that |which |users? |customers? |visitors? |people |we )?(?:should|must|has to|needs to)(?: be able to)?(?: be able to)?|be able to|(?:that|which) (?:shows?|lets? \\p{L}+)|(?:we |i )?(?:need|want|require)(?!\\s+(?:to\\s+(?!have|add|include|get|offer)|you|it|this|that))|has to have|should have|along with)" +
    `\\s+([^.!?;:\\n]{3,160}?)${STOP}`,
  "giu",
);
/** "We agreed on 5 pages, a donate button and a form" */
const AGREED = /(?<![\p{L}])(?:agreed|settled) on\s+([^.!?;:\n]{3,160}?)(?=[.!?;:\n]|$)/giu;
/** "Maria will send the logo and photos on Friday": who, what and when are one promise. */
const PROMISES = /(?<![\p{L}])(?!(?:You|This|That|It|What|Who|When|Which)\b)\p{Lu}[\p{L}.]+(?: \p{Lu}\p{L}+)? (?:will|can|is going to) (?:send|provide|supply|share|write|give|email|upload)\b[^.!?;\n]{3,80}/gu;
/** "Go live before Giving Tuesday", "ready before Diwali" */
const DEADLINE = /(?<![\p{L}])(?:go(?:es|ing)? live|launch(?:ed)?|live|ready|running|finished|delivered) (?:by|before|in time for) (?!then\b)(?:(?!(?:but|and|so|if|because)\b)[\p{L}\d'\u2019-]+ ?){1,8}/giu;
const HEADING = /\b(?:need|want|include|includes|features?|pages?|scope|requirements?|deliverables|looking for|must have|should have)\b[^\n]{0,30}:\s*$/i;
const REFUSED = /(?:n['\u2019]?t|\bnot|\bno|\bwithout|\bexclud\w*|\bskip)\b/i;
const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;
const JOINT = /\s*,\s*(?:and\s+)?|\s+(?:and|plus|with)\s+|\s*[&+]\s*/gi;
const OPENING = /^(?:(?:an?|the|some|any|also|to|you to|someone to|new|be|have|get|add|include|offer)\s+)+/i;
/** The start of another sentence, a person or a judgement. None of these is a thing to build. */
const NOT_A_THING = /^(?:i|we|you|it|they|he|she|this|that|these|those|them|him|her|us|me|my|our|your|is|are|was|just|only|only if|as|live|done|ready|fast|help|someone|somebody|work|know|look|make|keep|go|open|load|feel|running)\b/i;

/** "The old one looks dated" and "it has to be easy" are remarks, and "comments should be switched off" names nothing to build. */
const REMARK = /^(?:(?:old|current|existing|previous) (?:one|logo|site|website)\b|(?:(?:very|really|super) )?(?:easy|simple|quick|nice|good|clear)$|(?:(?:switched|turned) off|disabled)(?: (?:please|entirely|completely|everywhere|for now|for good))?$)/i;

const THINGS: DimensionId[] = ["deliverables", "features", "content"];
const MATERIAL = /^(?:logo|photos?|pictures?|images?|text|copy|content)$/i;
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
  const source = normalizeText(text);
  const known = rulesOnly(text).map((proposal) => ({ proposal, spans: findQuoteSpans(text, proposal.sourceQuote!, source) }));
  const added: Array<{ dimension: DimensionId; span: Span }> = [];
  const swallowed = new Set<Proposal>();
  const add = (dimension: DimensionId, span: Span) => {
    const phrase = text.slice(...span);
    if (phrase.split(/\s+/).length > (dimension === "deliverables" ? 12 : 9) || phrase.length < 3 || NOT_A_THING.test(phrase) || REMARK.test(phrase) || !hasSubstance(normal(phrase))) return;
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

  /** Takes the whole phrase, and everything the rules found inside it goes with it. */
  const addWhole = (dimension: DimensionId, m: RegExpExecArray, keepsMaterial = false) => {
    const span: Span = [m.index, m.index + m[0].trimEnd().length];
    if (/\b(?:n't|not|never)\b/i.test(text.slice(...span))) return;
    for (const { proposal, spans } of known) {
      if (!spans.some((s) => overlaps(s, span))) continue;
      if (keepsMaterial && MATERIAL.test(proposal.sourceQuote!)) proposal.dimension = "content";
      else if (proposal.dimension === dimension || proposal.dimension === "timeline") swallowed.add(proposal);
    }
    added.push({ dimension, span });
  };
  for (const m of text.matchAll(PROMISES)) if (!known.some(({ proposal, spans }) => proposal.dimension === "responsibilities" && spans.some((s) => overlaps(s, [m.index, m.index + m[0].length])))) addWhole("responsibilities", m, true);
  // "Before Black Friday" needs nothing more. "4 May" does, when the words are "before our store opening on 4 May".
  const saidInFull = (m: RegExpExecArray) =>
    known.some(({ proposal, spans }) => /^(?:by|before)\b(?! (?:the )?(?:end|start|beginning) of)/i.test(proposal.sourceQuote!) && spans.some((s) => overlaps(s, [m.index, m.index + m[0].length])));
  for (const m of text.matchAll(DEADLINE)) if (!saidInFull(m)) addWhole("timeline", m);

  for (const m of text.matchAll(JOB)) {
    const start = m.index + m[0].indexOf(m[1]);
    add("deliverables", [start, start + m[1].trimEnd().length]);
  }
  for (const m of text.matchAll(TO_MAKE)) {
    const span: Span = [m.index + m[0].length - m[1].length, m.index + m[0].length];
    if (!known.some(({ spans }) => spans.some((s) => overlaps(s, span)))) add("deliverables", span);
  }
  for (const m of text.matchAll(REPAIR_OR_MOVE)) if (!added.some((o) => overlaps(o.span, [m.index, m.index + m[0].length]))) addWhole("deliverables", m);
  let heading = false;
  let offset = 0;
  for (const line of text.split("\n")) {
    const mark = line.match(BULLET);
    if (mark && heading) add("features", [offset + mark[0].length, offset + line.trimEnd().length]);
    else if (line.trim() && !mark) heading = HEADING.test(line) && !REFUSED.test(line);
    offset += line.length + 1;
  }
  for (const m of [...text.matchAll(CAN_DO), ...text.matchAll(WISHES), ...text.matchAll(AGREED)]) {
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
