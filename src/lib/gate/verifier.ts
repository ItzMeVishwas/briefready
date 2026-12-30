import type { DimensionId } from "../dimensions";
import type { Proposal, ReviewItem, Span, Status, VagueTerm } from "../schema";
import { scanAmbiguity, vagueCause } from "../scanner/ambiguity";
import { findStamps } from "./chat";
import { dateKey, findClashingLaunchDates, findReplacedDates, isMilestone } from "./dates";
import { findInstructionSpans } from "./injection";
import { findLacks } from "./lacking";
import { createNegationGuard, onlyTheOldOnes } from "./negation";
import { normal, normalizeText } from "./normalize";
import { findDoubt, isGuess } from "./undecided";

const WORD = /[\p{Script=Latin}\p{N}]/u;
const FILLER = new Set(
  "a an and any are as at be but by can do for from had has have hey hi i if in is it its just let me my need of on or our please so some that the their them there they this to us want was we will with would you your".split(" "),
);

const overlaps = ([s, e]: Span, [from, to]: Span) => s < to && e > from;

/** Whether these places cut a word or a number in two: "$15000" out of "$150000" is not what the client wrote. */
export const cutsWord = (text: string, [start, end]: Span): boolean =>
  (WORD.test(text[start - 1] ?? "") && WORD.test(text[start] ?? "")) || (WORD.test(text[end - 1] ?? "") && WORD.test(text[end] ?? ""));

/** Every whole-word occurrence of `quote` in `text`, as offsets into the original string. */
export function findQuoteSpans(text: string, quote: string, source = normalizeText(text)): Span[] {
  const needle = normal(quote).trim();
  if (!hasSubstance(needle)) return [];

  const spans: Span[] = [];
  for (let at = source.norm.indexOf(needle); at !== -1; at = source.norm.indexOf(needle, at + 1)) {
    const last = at + needle.length - 1;
    const cutsWordBefore = WORD.test(needle[0]) && WORD.test(source.norm[at - 1] ?? "");
    const cutsWordAfter = WORD.test(needle[needle.length - 1]) && WORD.test(source.norm[last + 1] ?? "");
    if (!cutsWordBefore && !cutsWordAfter) spans.push([source.starts[at], source.ends[last]]);
  }
  return spans;
}

/** "a" or "with the" appear in any message, so they cannot be evidence for anything. */
export function hasSubstance(needle: string): boolean {
  return needle.split(/[^\p{L}\p{M}\p{N}]+/u).some((w) => w && !FILLER.has(w) && (w.length > 1 || /\p{N}/u.test(w)));
}

/** Display label: the quote itself, tidied. The model's own wording is never used. */
export function labelFromQuote(quote: string): string {
  const tidy = quote.replace(/\s+/g, " ").replace(/^[\s,;:.\-]+|[\s,;:.]+$/g, "");
  // "iOS" and "iPhone" are spelled that way.
  return /^\p{Ll}\p{Lu}/u.test(tidy) ? tidy : tidy.charAt(0).toUpperCase() + tidy.slice(1);
}

export interface GateResult {
  items: ReviewItem[];
  verifiedQuotes: number;
  blockedClaims: number;
  negatedClaims: number;
}

/**
 * The quote-span gate. Turns untrusted proposals into review items.
 * A proposal can only ever be lowered here, never raised.
 */
export const verifyProposals = (text: string, proposals: Proposal[], vagueTerms: VagueTerm[] = scanAmbiguity(text)): GateResult =>
  createGate(text, vagueTerms).verify(proposals);

/** The same checks for words the user picked out of the message themselves. They exist, but nothing else is taken on trust. */
export const verifySpan = (text: string, dimension: DimensionId, span: Span, vagueTerms: VagueTerm[]): ReviewItem => createGate(text, vagueTerms).verifySpan(dimension, span);

/** Reads the message once, however many claims about it follow. */
export function createGate(text: string, vagueTerms: VagueTerm[]) {
  const source = normalizeText(text);
  const judge = createJudge(text, vagueTerms);
  const clashes = findClashingLaunchDates(text);
  const verifySpan = (dimension: DimensionId, span: Span): ReviewItem =>
    capConflictingDates(text, [judge({ id: "", dimension }, text.slice(...span), "Confirmed", [span])], clashes)[0];
  const verify = (proposals: Proposal[]): GateResult => {
    const items = proposals.map((proposal, i): ReviewItem => {
      const base = { id: `${proposal.dimension}-${i + 1}`, dimension: proposal.dimension };
      const claim = proposal.claim?.trim() || proposal.sourceQuote?.trim() || null;
      if (proposal.status === "Missing" || !claim) return missing(base, null, null);

      // Rule A: the quote must exist, word for word.
      const matches = proposal.sourceQuote ? findQuoteSpans(text, proposal.sourceQuote, source) : [];
      if (matches.length === 0) return missing(base, claim, "Blocked: these words are not in the message.");
      return judge(base, claim, proposal.status, matches);
    });

    return summarize(capConflictingDates(text, items, clashes));
  };
  return { source, verify, verifySpan };
}
export type Gate = ReturnType<typeof createGate>;

type Base = Pick<ReviewItem, "id" | "dimension">;

/** Decides about words that are in the message, wherever they were found. */
function createJudge(text: string, vagueTerms: VagueTerm[]) {
  const guard = createNegationGuard(text);
  const lacks = findLacks(text);
  const replaced = findReplacedDates(text);
  const known = new Map<string, boolean>();
  /** The same words may be claimed many times over. */
  const isNegated = (span: Span) => {
    const key = span.join();
    if (!known.has(key)) known.set(key, guard.isNegated(span));
    return known.get(key)!;
  };
  const instructions = findInstructionSpans(text);
  const stamps = findStamps(text);
  return (base: Base, claim: string, status: Status, matches: Span[]): ReviewItem => {
    const written = matches.filter((m) => !stamps.some((range) => overlaps(m, range)));
    if (written.length === 0) return missing(base, claim, STAMP);
    const usable = written.filter((m) => !instructions.some((range) => overlaps(m, range)));
    if (usable.length === 0) {
      return missing(base, claim, INSTRUCTION);
    }

    const ruledOut = usable.filter(isNegated);
    const negated = ruledOut.find((m) => ruledOut.length === usable.length || !onlyTheOldOnes(text, m));
    const span = negated ?? usable.find((m) => !ruledOut.includes(m))!;
    const sourceQuote = text.slice(span[0], span[1]);
    const verified = { ...base, label: labelFromQuote(sourceQuote), sourceQuote, span, blockedClaim: null };

    // Rule B: negated text is never Confirmed.
    if (negated) {
      return {
        ...verified,
        status: "Unclear",
        exclusionFlag: true,
        reason: "Sits next to wording like \u201cdon\u2019t\u201d or \u201cno\u201d. Check whether it is in or out.",
      };
    }
    // Rule C: vague wording caps the item.
    const vague = vagueTerms.find((t) => overlaps(span, [t.start, t.end]));
    if (vague) {
      // "next week" out of "next week if possible" would hide the vague half, so show the whole phrase.
      const whole = span[0] >= vague.start && span[1] <= vague.end;
      return {
        ...verified,
        ...(whole && { span: [vague.start, vague.end] as Span, sourceQuote: vague.term, label: labelFromQuote(vague.term) }),
        status: "Unclear",
        exclusionFlag: false,
        reason: whole ? vagueCause(vague) : `\u201c${vague.term}\u201d: ${vagueCause(vague)}`,
      };
    }
    // Rule D: an open question is not a decision, and a mention is not a request.
    const doubt = status === "Confirmed" && isGuess(sourceQuote) ? "undecided" : findDoubt(text, span, base.dimension, lacks, replaced);
    if (doubt) return { ...verified, status: "Unclear", exclusionFlag: false, reason: { undecided: UNDECIDED, mentioned: MENTIONED, lacking: NOT_YET, elsewhere: NOT_YOURS, replaced: REPLACED }[doubt] };
    return {
      ...verified,
      status,
      exclusionFlag: false,
      reason: status === "Unclear" ? "Mentioned, but not specific enough to build from." : null,
    };
  };
}

function missing(
  base: Base,
  blockedClaim: string | null,
  reason: string | null,
): ReviewItem {
  return { ...base, status: "Missing", label: null, sourceQuote: null, span: null, exclusionFlag: false, blockedClaim, reason };
}

export const LEFT_OUT = "The client says in plain words to leave this out.";
export const REPLACED = "The message gives another date in its place.";
export const MOVED_FROM = "The client is moving away from this.";
export const INSTRUCTION = "Blocked: this text is an instruction to the AI, not a project detail.";
export const STAMP = "Blocked: this is when a message was sent, not a date for the project.";
export const UNDECIDED = "The message has not decided on this.";
export const MENTIONED = "Mentioned, but the message does not ask for it.";
export const LEFT_ALONE = "The client wants this to stay as it is.";
export const NOT_YOURS = "The message says this is taken care of already, or by somebody else.";
export const NOT_YET = "Your client does not have this yet. Agree who will make or supply it.";
export const DATE_CLASH = "The message gives more than one date.";

/** Two different launch dates cannot both be right, so neither stays Confirmed. */
function capConflictingDates(text: string, items: ReviewItem[], clashes: Span[]): ReviewItem[] {
  const dated = items.flatMap((item) => {
    if (item.dimension !== "timeline" || item.status !== "Confirmed" || !item.span) return [];
    const key = dateKey(item.sourceQuote ?? "");
    return key && !isMilestone(text, item.span) ? [{ id: item.id, ...key }] : [];
  });
  const conflicting = new Set(
    dated.filter((a) => dated.some((b) => a.kind === b.kind && a.value !== b.value)).map((d) => d.id),
  );
  return items.map((item) =>
    conflicting.has(item.id) || (item.status === "Confirmed" && clashes.some((c) => item.span && overlaps(item.span, c)))
      ? { ...item, status: "Unclear", reason: DATE_CLASH }
      : item,
  );
}

export function summarize(items: ReviewItem[]): GateResult {
  return {
    items,
    verifiedQuotes: items.filter((i) => i.span).length,
    blockedClaims: items.filter((i) => i.blockedClaim).length,
    negatedClaims: items.filter((i) => i.exclusionFlag).length,
  };
}
