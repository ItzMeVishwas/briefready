import { ABOUT_US, clientQuestions } from "./composer/asked";
import { DIMENSION_IDS, type DimensionId } from "./dimensions";
import { namesPages, rulesOnly } from "./fallback/rulesOnly";
import { bringsIt, fileUnder, fileVague } from "./filing";
import { inContext } from "./gate/context";
import { findClashingLaunchDates, findDeadlines, isMilestone } from "./gate/dates";
import { createNegationGuard, findLeftBehind, findNotNeeded, findNotRequired, findRefused, isLeftAlone, isPlainNo } from "./gate/negation";
import { normal } from "./gate/normalize";
import { wordsBefore } from "./gate/sentences";
import { createGate, DATE_CLASH, findQuoteSpans, hasSubstance, INSTRUCTION, labelFromQuote, LEFT_ALONE, LEFT_OUT, MOVED_FROM, summarize, type Gate } from "./gate/verifier";
import { isLeftOutMoment, scanAmbiguity, vagueCause } from "./scanner/ambiguity";
import { withReadableNames } from "./pii/hidden-names";
import type { Proposal, ReviewItem, ReviewResponse, Span, VagueTerm } from "./schema";

export type ReviewCore = Pick<ReviewResponse, "items" | "vagueTerms"> & {
  verifiedQuotes: number;
  blockedClaims: number;
  negatedClaims: number;
};

/** Runs proposals through the gate, then guarantees all 7 dimensions and every vague term are covered. */
export function buildReview(text: string, claims: Proposal[]): ReviewCore {
  return withReadableNames(text, (message, readable) =>
    review(message, claims.map((c) => ({ ...c, claim: c.claim && readable(c.claim), sourceQuote: c.sourceQuote && readable(c.sourceQuote) }))),
  );
}

function review(text: string, claims: Proposal[]): ReviewCore {
  const vagueTerms = scanAmbiguity(text);
  const gate = createGate(text, vagueTerms);
  const leftOut = [...createNegationGuard(text).leftOut, ...findNotRequired(text)];
  const decided = [...leftOut, ...findNotNeeded(text)];
  const behind = findLeftBehind(text);
  const isOneOf = (spans: Span[], [start, end]: Span) => spans.some(([s, e]) => s === start && e === end);
  const toUs = clientQuestions(text).flatMap((q) => (q.wish ? [] : [q.span]));
  const proposals = claims.flatMap(partRefusal).flatMap((claim) => standAlone(text, claim, leftOut, toUs, gate) ?? []).map((claim) => brought(text, claim, gate));
  const answers = gate.verify(proposals).items;
  // The built-in rules read the same message through the same gate. They only fill in what the model blurred or skipped.
  const known = gate.verify(rulesOnly(text).map((claim) => brought(text, claim, gate))).items;
  const facts = known.filter((i) => i.status === "Confirmed");

  const proposed = answers
    .flatMap((item, i) => (proposals[i].status === "Confirmed" && factsWithin(text, item, facts, vagueTerms)) || [item])
    .map((item) => ({ ...item, dimension: fileUnder(text, item) }))
    .map((item, _, all) => (all.some((o) => isWhole(o)) && isPart(item) ? { ...item, dimension: "features" as const } : item));
  const limits = known.filter(
    ({ dimension, span }) =>
      dimension === "constraints" && span &&
      !proposed.some((i) => i.span && i.span[0] <= span[0] && i.span[1] >= span[1] && (i.status === "Confirmed" || i.exclusionFlag)),
  );
  const exclusions = known.filter(
    ({ dimension, span, exclusionFlag }) =>
      exclusionFlag && THINGS.includes(dimension) && !proposed.some((i) => i.exclusionFlag && overlaps(i.span, span)),
  );
  // Pages the message lists and promises it makes are read from the message too, in case the model passed over them.
  const has = (dimension: DimensionId) => proposed.some((i) => i.dimension === dimension && i.span);
  const passedOver = facts.filter(
    ({ dimension, span, sourceQuote }) =>
      (dimension === "deliverables" && namesPages(sourceQuote!) && sourceQuote!.includes(",") && !proposed.some((i) => overlaps(i.span, span))) ||
      (dimension === "responsibilities" && !has("responsibilities")),
  );
  const deadlines = findDeadlines(text)
    .filter((span) => !isMilestone(text, span) && !proposed.some((i) => i.dimension === "timeline" && overlaps(i.span, span)))
    .flatMap((span) => gate.verify([asClaim("timeline", text.slice(...span))]).items)
    .filter((i) => i.status === "Confirmed");
  const ruledOut = [...proposed, ...exclusions].filter((i) => i.exclusionFlag);
  const refused = [...leftOut, ...findRefused(text)]
    .filter((span, i, all) => !ruledOut.some((o) => overlaps(o.span, span)) && !all.slice(0, i).some((o) => overlaps(o, span)))
    .flatMap((span) => gate.verify([asClaim("features", text.slice(...span))]).items)
    .filter((i) => i.exclusionFlag);
  const flagged = [...ruledOut, ...refused];
  const gated = dedupe([...proposed.filter((i) => !repeatsExclusion(i, flagged)), ...limits, ...passedOver, ...deadlines, ...exclusions, ...refused])
    .map((i) => {
      if (!i.exclusionFlag) return i;
      const reason = isOneOf(behind, i.span!) ? MOVED_FROM : isLeftAlone(text, i.span!) ? LEFT_ALONE : isOneOf(decided, i.span!) || isPlainNo(text, i.span!) ? LEFT_OUT : i.reason;
      return { ...i, reason };
    });

  // Vague terms and clashing dates the model overlooked still need a review item to point at.
  const uncovered = [
    ...vagueTerms.map((t) => unclearItem(text, fileVague(text, t, facts), [t.start, t.end], vagueCause(t))),
    ...findClashingLaunchDates(text).map((span) => unclearItem(text, "timeline", span, DATE_CLASH)),
  ].filter(({ span }) => !gated.some((i) => overlaps(i.span, span)))
    // "Faster" alone does not say what is slow now.
    .map((item) => {
      const span = inContext(text, item.span);
      return span === item.span ? item : { ...item, span, sourceQuote: text.slice(...span), label: labelFromQuote(text.slice(...span)) };
    });

  const evidence = [...gated, ...uncovered].filter((i) => i.span || i.blockedClaim);
  const items = DIMENSION_IDS.flatMap((dimension) => {
    const own = evidence
      .filter((i) => i.dimension === dimension)
      .sort((a, b) => (a.span?.[0] ?? Infinity) - (b.span?.[0] ?? Infinity));
    return own.length > 0 ? own : [emptyItem(dimension)];
  }).map((item, i) => ({ ...item, id: `item-${i + 1}` }));

  return { ...summarize(items), vagueTerms };
}

const THINGS: DimensionId[] = ["deliverables", "features", "content"];

const overlaps = (a: Span | null, b: Span | null) => a !== null && b !== null && a[0] < b[1] && a[1] > b[0];

/**
 * "simple landing page" is one solid fact and one vague word, but quoted together the vague word caps both.
 * Returns the facts on their own when the rules know them and every other word is vague or filler, else null.
 * The vague word still gets an item of its own, because `buildReview` covers every vague term.
 */
function factsWithin(text: string, { status, exclusionFlag, span }: ReviewItem, facts: ReviewItem[], vagueTerms: VagueTerm[]) {
  const vague = vagueTerms.map((t): Span => [t.start, t.end]).filter((t) => overlaps(t, span));
  if (!span || status !== "Unclear" || exclusionFlag || vague.length === 0) return null;
  const inside = facts.filter((f) => f.span![0] >= span[0] && f.span![1] <= span[1]);
  if (inside.length === 0) return null;
  const rest = Array.from({ length: span[1] - span[0] }, (_, i) => span[0] + i)
    .map((at) => ([...vague, ...inside.map((f) => f.span!)].some(([s, e]) => at >= s && at < e) ? " " : text[at]))
    .join("");
  return hasSubstance(normal(rest)) ? null : inside;
}

const EXCLUDING = /\b(?:no|not|don'?t|do|without|skip|exclud(?:e|ed|es|ing)|exclusions?|avoid|never|leave|out|include|add|want|need)\b/g;

/** A blocked paraphrase such as "no newsletter" says nothing new once the newsletter itself is flagged. */
function repeatsExclusion({ blockedClaim, reason }: ReviewItem, exclusions: ReviewItem[]): boolean {
  if (!blockedClaim || reason === INSTRUCTION) return false;
  const thing = normal(blockedClaim).replace(EXCLUDING, " ").replace(/\b(?:an?|the|any|or|and)\b/g, " ").replace(/\s+/g, " ").trim();
  return exclusions.some((i) => findQuoteSpans(i.sourceQuote ?? "", thing).length > 0);
}

/** "Classy, no scales of justice" is a look and a refusal. Quoted together, the refusal would swallow the look. */
function partRefusal(claim: Proposal): Proposal[] {
  const [, wanted, refused] = claim.sourceQuote?.match(/^([^,;]+)[,;]\s+((?:no|not|without)\s[^,;]+)$/i) ?? [];
  return refused ? [wanted, refused].map((sourceQuote) => ({ ...claim, claim: sourceQuote, sourceQuote })) : [claim];
}

/** A donate button is delivered as part of the site, so it is listed as something the site does. */
const PART = /\b(?:buttons?|forms?|log-?in|sign[- ]?up|search|chat|maps?|calendar|reminders?|notifications?|alerts?)$/i;
const isPart = ({ dimension, sourceQuote }: ReviewItem) => dimension === "deliverables" && PART.test(sourceQuote ?? "");
const isWhole = (item: ReviewItem) => item.dimension === "deliverables" && item.status === "Confirmed" && !isPart(item) && /\b(?:sites?|websites?|pages?|apps?|stores?|shop|portal)\b/i.test(item.sourceQuote ?? "");

/** "My restaurant" says who is asking. It gives nobody anything to do. */
const ONLY_A_BUSINESS = /^(?:my|our) (?:[\p{L}-]+ ){0,3}(?:restaurant|salon|shop|store|caf[e\u00e9]|clinic|studio|gym|school|brand|business|company|startup|agency|bakery|hotel|practice|firm)$/iu;
/** "You tell me" gives the client nothing to do. It is answered among the questions they asked. */
const YOURS_TO_DECIDE = /^(?:(?:you|u) (?:tell|advise) (?:me|us)|(?:you|u) (?:decide|choose)|up to (?:you|u)|your call)[.!?]?$/i;
/** "Before the 15th would be nice" asks for nothing that is nice. */
const ONLY_PRAISE = /^(?:nice|great|good|lovely|perfect|awesome|amazing|cool)$/i;
const POLITELY = /(?:would|['\u2019]d) (?:\w+ )?be $/i;
const OUT_OF_SCOPE_HEADING = /^(?:not in scope|out of scope|not included|excluded|exclusions)\s*:\s*$/i;

const asClaim = (dimension: DimensionId, sourceQuote: string): Proposal => ({ dimension, claim: sourceQuote, status: "Confirmed", sourceQuote });

/**
 * The claim with a quote that can be read without the message beside it, or null when it is no point of its own:
 * in "skip the sponsor page this year", the year is not a date for the project, and in "how fast can you do it?"
 * nobody has asked for anything to be fast.
 */
function standAlone(text: string, claim: Proposal, leftOut: Span[], toUs: Span[], { source }: Gate): Proposal | null {
  const [span] = claim.sourceQuote ? findQuoteSpans(text, claim.sourceQuote, source) : [];
  if (!span) return claim;
  if (YOURS_TO_DECIDE.test(claim.sourceQuote!.trim()) || (ONLY_PRAISE.test(claim.sourceQuote!.trim()) && POLITELY.test(wordsBefore(text, span[0])))) return null;
  if (claim.dimension === "responsibilities" && ONLY_A_BUSINESS.test(claim.sourceQuote!.trim())) return null;
  if (claim.dimension === "timeline" && isLeftOutMoment(text, span[0])) return null;
  if ((["timeline", "constraints", "responsibilities"].includes(claim.dimension) || ABOUT_US.test(claim.sourceQuote!.trim())) && toUs.some(([s, e]) => span[0] >= s && span[1] <= e)) return null;
  const line = leftOut.find(([s, e]) => (span[0] >= s || OUT_OF_SCOPE_HEADING.test(text.slice(span[0], s))) && span[1] <= e && span[1] > s && e - s <= 80);
  const wider = line ?? inContext(text, span);
  return wider === span ? claim : { ...claim, sourceQuote: text.slice(...wider) };
}

/** "We already have a logo" is content, whatever part it was claimed for, so it is judged as content. */
function brought(text: string, claim: Proposal, { source }: Gate): Proposal {
  const [span] = claim.dimension === "deliverables" && claim.sourceQuote ? findQuoteSpans(text, claim.sourceQuote, source) : [];
  return span && bringsIt(text, text.slice(...span), span) ? { ...claim, dimension: "content" } : claim;
}

function unclearItem(text: string, dimension: DimensionId, span: Span, reason: string) {
  const sourceQuote = text.slice(...span);
  return {
    id: "", dimension, status: "Unclear", label: labelFromQuote(sourceQuote), sourceQuote, span,
    exclusionFlag: false, blockedClaim: null, reason,
  } satisfies ReviewItem;
}

function emptyItem(dimension: DimensionId): ReviewItem {
  return {
    id: dimension, dimension, status: "Missing", label: null, sourceQuote: null, span: null,
    exclusionFlag: false, blockedClaim: null, reason: "The message does not mention this.",
  };
}

/** Drops repeated claims: the same words cited twice, or a quote nested in an equal-status quote. */
function dedupe(items: ReviewItem[]): ReviewItem[] {
  return items.filter((item, i) => {
    if (!item.span) {
      return !item.blockedClaim || items.findIndex((o) => o.blockedClaim === item.blockedClaim) === i;
    }
    const [s, e] = item.span;
    return !items.some((other, j) => {
      if (i === j || !other.span) return false;
      const [os, oe] = other.span;
      if (os === s && oe === e) return j < i;
      return other.dimension === item.dimension && other.status === item.status && os <= s && oe >= e;
    });
  });
}
