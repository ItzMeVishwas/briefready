import { DIMENSION_IDS, type DimensionId } from "./dimensions";
import { isLimit, rulesOnly } from "./fallback/rulesOnly";
import { findClashingLaunchDates } from "./gate/dates";
import { DATE_CLASH, labelFromQuote, summarize, verifyProposals } from "./gate/verifier";
import { scanAmbiguity, vagueCause } from "./scanner/ambiguity";
import type { Proposal, ReviewItem, ReviewResponse, Span, VagueCategory } from "./schema";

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
  const proposed = verifyProposals(text, proposals, vagueTerms).items.map(refile);
  // Limits the model overlooked, found by the built-in rules and put through the same gate.
  const limits = verifyProposals(text, rulesOnly(text).filter((p) => p.dimension === "constraints"), vagueTerms).items.filter(
    ({ span }) => span && !proposed.some((i) => i.span && i.span[0] <= span[0] && i.span[1] >= span[1] && (i.status === "Confirmed" || i.exclusionFlag)),
  );
  const gated = dedupe([...proposed, ...limits]);

  // Vague terms and clashing dates the model overlooked still need a review item to point at.
  const uncovered = [
    ...vagueTerms.map((t) => unclearItem(text, CATEGORY_DIMENSION[t.category], [t.start, t.end], vagueCause(t))),
    ...findClashingLaunchDates(text).map((span) => unclearItem(text, "timeline", span, DATE_CLASH)),
  ].filter(({ span: [start, end] }) => !gated.some((i) => i.span && i.span[0] < end && i.span[1] > start));

  const evidence = [...gated, ...uncovered].filter((i) => i.span || i.blockedClaim);
  const items = DIMENSION_IDS.flatMap((dimension) => {
    const own = evidence
      .filter((i) => i.dimension === dimension)
      .sort((a, b) => (a.span?.[0] ?? Infinity) - (b.span?.[0] ?? Infinity));
    return own.length > 0 ? own : [emptyItem(dimension)];
  }).map((item, i) => ({ ...item, id: `item-${i + 1}` }));

  return { ...summarize(items), vagueTerms };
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
