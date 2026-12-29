import { DIMENSION_IDS, type DimensionId } from "./dimensions";
import { isLimit, rulesOnly } from "./fallback/rulesOnly";
import { findClashingLaunchDates } from "./gate/dates";
import { normalizeText } from "./gate/normalize";
import { DATE_CLASH, findQuoteSpans, hasSubstance, INSTRUCTION, labelFromQuote, summarize, verifyProposals } from "./gate/verifier";
import { scanAmbiguity, vagueCause } from "./scanner/ambiguity";
import type { Proposal, ReviewItem, ReviewResponse, Span, VagueCategory, VagueTerm } from "./schema";

const CATEGORY_DIMENSION: Record<VagueCategory, DimensionId> = {
  style: "done",
  scope: "constraints",
  budget: "constraints",
  urgency: "timeline",
  "soft-date": "timeline",
};

export type ReviewCore = Pick<ReviewResponse, "items" | "vagueTerms"> & {
  verifiedQuotes: number;
  blockedClaims: number;
  negatedClaims: number;
};

/** Runs proposals through the gate, then guarantees all 7 dimensions and every vague term are covered. */
export function buildReview(text: string, proposals: Proposal[]): ReviewCore {
  const vagueTerms = scanAmbiguity(text);
  const answers = verifyProposals(text, proposals, vagueTerms).items;
  // The built-in rules read the same message through the same gate. They only fill in what the model blurred or skipped.
  const known = verifyProposals(text, rulesOnly(text), vagueTerms).items;
  const facts = known.filter((i) => i.status === "Confirmed");

  const proposed = answers
    .flatMap((item, i) => (proposals[i].status === "Confirmed" && factsWithin(text, item, facts, vagueTerms)) || [item])
    .map(refile);
  const limits = known.filter(
    ({ dimension, span }) =>
      dimension === "constraints" && span &&
      !proposed.some((i) => i.span && i.span[0] <= span[0] && i.span[1] >= span[1] && (i.status === "Confirmed" || i.exclusionFlag)),
  );
  const exclusions = known.filter(
    ({ dimension, span, exclusionFlag }) =>
      exclusionFlag && THINGS.includes(dimension) && !proposed.some((i) => i.exclusionFlag && overlaps(i.span, span)),
  );
  const flagged = [...proposed, ...exclusions].filter((i) => i.exclusionFlag);
  const gated = dedupe([...proposed.filter((i) => !repeatsExclusion(i, flagged)), ...limits, ...exclusions]);

  // Vague terms and clashing dates the model overlooked still need a review item to point at.
  const uncovered = [
    ...vagueTerms.map((t) => unclearItem(text, CATEGORY_DIMENSION[t.category], [t.start, t.end], vagueCause(t))),
    ...findClashingLaunchDates(text).map((span) => unclearItem(text, "timeline", span, DATE_CLASH)),
  ].filter(({ span }) => !gated.some((i) => overlaps(i.span, span)));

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
  return hasSubstance(normalizeText(rest).norm) ? null : inside;
}

const EXCLUDING = /\b(?:no|not|don'?t|do|without|skip|exclud(?:e|ed|es|ing)|exclusions?|avoid|never|leave|out|include|add|want|need)\b/g;

/** A blocked paraphrase such as "no newsletter" says nothing new once the newsletter itself is flagged. */
function repeatsExclusion({ blockedClaim, reason }: ReviewItem, exclusions: ReviewItem[]): boolean {
  if (!blockedClaim || reason === INSTRUCTION) return false;
  const thing = normalizeText(blockedClaim).norm.replace(EXCLUDING, " ").replace(/\b(?:an?|the|any|or|and)\b/g, " ").replace(/\s+/g, " ").trim();
  return exclusions.some((i) => findQuoteSpans(i.sourceQuote ?? "", thing).length > 0);
}

/** Models sometimes file a limit as the finish line, which would hide the question about who signs off. */
function refile(item: ReviewItem): ReviewItem {
  return item.dimension === "done" && item.sourceQuote && isLimit(item.sourceQuote) ? { ...item, dimension: "constraints" } : item;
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
