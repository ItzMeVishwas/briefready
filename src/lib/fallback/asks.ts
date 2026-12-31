import type { DimensionId } from "../dimensions";
import { findQuoteSpans, hasSubstance } from "../gate/verifier";
import { scanAmbiguity } from "../scanner/ambiguity";
import { normal, normalizeText } from "../gate/normalize";
import { withReadableNames } from "../pii/hidden-names";
import type { Proposal, Span } from "../schema";
import { onceEach, rulesOnly } from "./rulesOnly";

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
const THING =
  "system|platform|portal|tool|software|site|page|video|trailer|tracker|spreadsheet|calculator|flyer|leaflet|poster|banner|presentation|pitch deck|illustrations?|infographic|plugin|extension|invitations?|" +
  "films?|reels|(?:pitch |investor )?deck|(?:menu|box|boxes|label|packaging|invitation|t-?shirt|brand|sari|cover) design|headshots|portraits?|case stud(?:y|ies)|voice[- ]?over|podcast|stickers?|mood ?boards?|animation|jingle|resume|newsletter|articles|show ?reel|menu cards?|livery|(?:van|car|vehicle|truck|bus|window|shop ?front) (?:wraps?|graphics|livery|signs?|signage)|signage|uniforms?";
/** "Investor deck, 12 slides", "Headshots for 22 staff": a message that opens with the thing itself. */
const OPENS_WITH = new RegExp(
  `^\\s*(?:(?:hi|hello|hey|good (?:morning|afternoon|evening|day)|morning)(?![\\p{L}])[^.,!?\\n]{0,20}[.,!?]\\s*)?((?:(?!(?:i|we|you|my|our|the|this|that|it|old|please|pls|need|needs|want|can|could|and|no|not|is|are|for|of|to|your|about)(?![\\p{L}]))[\\p{L}'\\u2019-]+ ){0,3}?(?:${THING}))(?= for (?!sale)|\\s*(?:[,.\\n]|$))`,
  "iu",
);
/** "Our school needs a system where teachers mark attendance", "can you make a promo video for our app": the thing itself, without "simple" or "new". */
const TO_MAKE = new RegExp(
  "(?<![\\p{L}])(?:needs?|wants?|wanted|build|create|make|design|looking for|like|after|(?:can|could) (?:you|u) (?:please )?do)\\s+(?:(?:us|me)\\s+)?(?:(?:an?|the|some)\\s+)?(?:(?:very|simple|basic|small|new|modern|nice|clean|quick|good|proper|better|cheap|professional|beautiful)\\s+)*" +
    `((?:(?!(?:an?|the|and|or|of|to|for|with|on|in|is|our|my|your|you|we|i|it|this|that|people|help|someone)(?![\\p{L}]))[\\p{L}\\d-]+ ){0,3}?(?:${THING}))` +
    "(?=\\s+(?:where|that|which|to|for|so|in|with|from|showing|written|made|designed|done|edited|please|pls)(?![\\p{L}])|\\s*(?:[.,;!?\\n]|$))",
  "giu",
);
/** "A page where people can see my timetable and pay for a pass" */
const CAN_DO = /(?<![\p{L}])(?:where|so|so that)\s+(?:[\p{L}]+\s+){1,2}can\s+([^.!?;:\n]{3,160}?)(?=,? but\s|\s*(?:[.!?;:\n]|$))/giu;
const WISHES = new RegExp(
  "(?<![\\p{L}])(?:(?:it |that |which |users? |customers? |visitors? |people |we )?(?:should|must|has to|needs to)(?: be able to)?(?: be able to)?|be able to|(?:that|which) (?:shows?|lets? \\p{L}+)|(?<!(?<![\\p{L}])(?:you|u) )(?:we |i )?(?:need|want|require)(?!\\s+(?:to\\s+(?!have|add|include|get|offer)|you|it|this|that))|has to have|should have|along with)" +
    `\\s+([^.!?;:\\n]{3,160}?)${STOP}`,
  "giu",
);
/** "We agreed on 5 pages, a donate button and a form" */
const AGREED = /(?<![\p{L}])(?:agreed|settled) on\s+(?!(?:the phone|a call|call|whatsapp)(?![\p{L}]))([^.!?;:\n]{3,160}?)(?=[.!?;:\n]|$)/giu;
/** "Maria will send the logo and photos on Friday": who, what and when are one promise. */
const PROMISES = /(?<![\p{L}])(?!(?:You|This|That|It|What|Who|When|Which)\b)\p{Lu}[\p{L}.]+(?: \p{Lu}\p{L}+)? (?:will|can|is going to) (?:send|provide|supply|share|write|give|email|upload)\b[^.!?;\n]{3,80}/gu;
/** "Go live before Giving Tuesday", "ready before Diwali" */
const DEADLINE = /(?<![\p{L}])(?:go(?:es|ing)? live|launch(?:ed)?|live|ready|running|finished|delivered) (?:by|before|in time for) (?!then\b)(?:(?!(?:but|and|so|if|because)\b)[\p{L}\d'\u2019-]+ ?){1,8}/giu;
const HEADING = /\b(?:need|want|include|includes|features?|pages?|scope|requirements?|deliverables|looking for|must have|should have)\b[^\n]{0,30}:\s*$/i;
/** "Modules: visitor entry, notice board": what the word before the colon announces. */
const ANNOUNCES = /(?<![\p{L}])(?:modules?|features?|must[- ]haves?|should have|needs?|needed|includ(?:es?|ing)|sections?|pages?|screens|functions?|functionality|core|requirements?|requirement is|scope|deliverables?|want|looking for)(?![\p{L}])/iu;
const COLON_LIST = /(?<=^|[.!?;\n]\s*)([^.!?;:\n]{2,40}):[ \t]*([^\n.!?;:]{3,300})/gu;
/** A list under such a line tells what is there, or how to reach somebody. */
const TELLS = /(?<![\p{L}])(?:have|has|had|ready|attached|details|contact|address|about (?:me|us)|references?|examples?|links?|payment|terms|timeline|dates?|hours|schedule|budget|prices?)(?![\p{L}])/iu;
/** "Rent" and "content" end in the same two letters as "dont". */
const REFUSED = /(?:n['\u2019]t|\b(?:do|does|did|wo|ca|is|are)nt|\bnot|\bno|\bwithout|\bexclud\w*|\bskip)\b/i;
const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;
const JOINT = /\s*,\s*(?:and\s+)?|\s+(?:and|plus|with)\s+|\s*[&+]\s*/gi;
const OPENING = /^(?:(?:an?|the|some|any|also|to|you to|someone to|new|be|have|get|add|include|offer)\s+)+/i;
/** The start of another sentence, a person or a judgement. None of these is a thing to build. */
const NOT_A_THING = /^(?:(?:one|over|sorting|words|phone|certified|all|more|stuff|things|plenty|enough|fine|okay|ok|sufficient|(?:its|their) own(?: [\p{L}]+)?)$|(?:by|before|after|until) |idk|dunno|i|we|you|it|they|he|she|this|that|these|those|them|him|her|us|me|my|our|your|is|are|was|just|only|only if|as|live|done|ready|fast|help|someone|somebody|work|know|look|make|keep|go|open|load|feel|running)\b/iu;

/** "The old one looks dated" and "it has to be easy" are remarks, and "comments should be switched off" names nothing to build. */
const REMARK = /^(?:(?:old|current|existing|previous) (?:one|logo|site|website)\b|(?:(?:very|really|super) )?(?:easy|simple|quick|nice|good|clear)$|(?:(?:switched|turned) off|disabled)(?: (?:please|entirely|completely|everywhere|for now|for good))?$|(?:last|next) (?:year|month|week|time|summer|winter)\b|.*\b(?:they|it|that) (?:was|were)\b)/i;

/** "We want an exhibition stand": asked for as one thing, in so many words. */
const ONE_THING = /(?<![\p{L}])(?:we|i|company|client)(?:['\u2019]d| would)? (?:need|want|like|require|are looking for|am looking for) (?:an?|some) (?:(?:new|simple|small|big|nice|good) )*$/iu;

/** "Link to", cut off before "that". */
const HALF_SAID = /\s(?:to|with|for|of|from|into)$/i;

const THINGS: DimensionId[] = ["deliverables", "features", "content"];
const MATERIAL = /^(?:logo|photos?|pictures?|images?|text|copy|content)$/i;
const overlaps = ([a, b]: Span, [c, d]: Span) => a < d && b > c;

function pieces(text: string, [start, end]: Span): Span[] {
  const words = text.slice(start, end);
  // "About the Team (six physios plus reception)" is one page.
  const inBrackets = (at: number) => words.lastIndexOf("(", at) > words.lastIndexOf(")", at) && words.indexOf(")", at) >= 0;
  const cuts = [0, ...Array.from(words.matchAll(JOINT)).filter((m) => !inBrackets(m.index)).flatMap((m) => [m.index, m.index + m[0].length]), words.length];
  return Array.from({ length: cuts.length / 2 }, (_, i): Span => {
    const raw = words.slice(cuts[2 * i], cuts[2 * i + 1]);
    const skip = raw.match(OPENING)?.[0].length ?? 0;
    const phrase = raw.slice(skip).replace(/\s+for each(?: one)?$/i, "").trimEnd();
    const from = start + cuts[2 * i] + skip;
    return [from, from + phrase.length];
  });
}

export function withoutModel(text: string): Proposal[] {
  return withReadableNames(text, asksIn);
}

function asksIn(text: string): Proposal[] {
  const source = normalizeText(text);
  const known = rulesOnly(text, true).map((proposal) => ({ proposal, spans: findQuoteSpans(text, proposal.sourceQuote!, source) }));
  const added: Array<{ dimension: DimensionId; span: Span }> = [];
  const swallowed = new Set<Proposal>();
  const add = (dimension: DimensionId, span: Span) => {
    const phrase = text.slice(...span);
    if (phrase.split(/\s+/).length > (dimension === "deliverables" ? 12 : 9) || phrase.length < 3 || NOT_A_THING.test(phrase) || REMARK.test(phrase) || HALF_SAID.test(phrase) || !hasSubstance(normal(phrase))) return;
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
    const already = known.filter(({ spans }) => spans.some((s) => overlaps(s, span)));
    // "We need four case studies written": what is usually material is the work itself here.
    for (const { proposal } of already) if (proposal.dimension === "content") proposal.dimension = "deliverables";
    if (already.length === 0) add("deliverables", span);
  }
  for (const m of text.matchAll(REPAIR_OR_MOVE)) if (!added.some((o) => overlaps(o.span, [m.index, m.index + m[0].length]))) addWhole("deliverables", m);
  const opens = text.match(OPENS_WITH);
  if (opens) {
    const start = opens.index! + opens[0].length - opens[1].length;
    const span: Span = [start, start + opens[1].length];
    if (!known.some(({ spans }) => spans.some((s) => overlaps(s, span)))) add("deliverables", span);
  }
  let heading = false;
  let offset = 0;
  const lines = text.split("\n");
  for (const [i, line] of lines.entries()) {
    const mark = line.match(BULLET);
    if (mark && heading) {
      // A long remark in brackets does not make the thing itself too long to read.
      const whole = line.trimEnd();
      const thing = whole.split(/\s+/).length > 9 ? whole.replace(/\s*\([^()]*\)$/, "") : whole;
      add("features", [offset + mark[0].length, offset + thing.length]);
    }
    else if (line.trim() && !mark) heading = !REFUSED.test(line) && (HEADING.test(line) || (!TELLS.test(line) && lines.slice(i + 1, i + 4).filter((next) => BULLET.test(next)).length === 3));
    offset += line.length + 1;
  }
  for (const m of text.matchAll(COLON_LIST)) {
    if (!ANNOUNCES.test(m[1]) || REFUSED.test(m[1])) continue;
    const start = m.index + m[0].length - m[2].length;
    for (const span of pieces(text, [start, start + m[2].length])) add(/(?<![\p{L}])pages(?![\p{L}])/iu.test(m[1]) ? "deliverables" : "features", span);
  }
  for (const m of [...text.matchAll(CAN_DO), ...text.matchAll(WISHES), ...text.matchAll(AGREED)]) {
    const start = m.index + m[0].length - m[1].length;
    const wishes = pieces(text, [start, start + m[1].length]);
    // "Payments should go through Stripe and PayPal" is a sentence, not a list.
    if (!NOT_A_THING.test(text.slice(...wishes[0]))) for (const span of wishes) add("features", span);
  }

  const kept = known.filter(({ proposal }) => !swallowed.has(proposal));
  // When nothing else is named to be made, the first thing they say they want is it.
  if (![...kept.map((k) => k.proposal), ...added].some((p) => p.dimension === "deliverables")) {
    const [first] = added.filter((a) => a.dimension === "features").sort((a, b) => a.span[0] - b.span[0]);
    if (first && ONE_THING.test(text.slice(0, first.span[0])) && !kept.some(({ proposal, spans }) => proposal.dimension === "features" && spans.some((s) => s[0] < first.span[0]))) first.dimension = "deliverables";
  }
  const isNew = onceEach(text);
  for (const { proposal, spans } of kept) if (THINGS.includes(proposal.dimension) && spans[0]) isNew(spans[0]);
  return [
    ...kept.map(({ proposal }) => proposal),
    ...added.filter(({ span }) => isNew(span)).map(({ dimension, span }): Proposal => {
      const quote = text.slice(...span);
      return { dimension, claim: quote, status: "Confirmed", sourceQuote: quote };
    }),
  ];
}
