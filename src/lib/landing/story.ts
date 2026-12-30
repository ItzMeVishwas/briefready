import { DIMENSIONS, type DimensionId } from "../dimensions";
import { rulesOnly } from "../fallback/rulesOnly";
import { createNegationGuard, NEGATION_WINDOW, type NegationTrigger } from "../gate/negation";
import { normalizeText } from "../gate/normalize";
import { sentenceEnd, sentenceStart } from "../gate/sentences";
import { hasSubstance, MENTIONED, UNDECIDED } from "../gate/verifier";
import { maskPII } from "../pii/masker";
import { customAttack, runAttack, type AttackResult, type Verdict } from "../redteam/attacks";
import { inventedFor } from "../redteam/invented";
import { buildReview } from "../review";
import { SAMPLES } from "../samples";
import type { Span } from "../schema";
import { sharedBrief, type SharedBrief } from "../share/shared-brief";
import { initialState, questionRows, reduce, type QuestionRow, type WorkspaceState } from "../workspace/state";

/**
 * Everything the landing page shows is worked out here by the same code that runs a review,
 * with the built-in rules in place of a model. Nothing on the page is typed in by hand.
 */
export const STORY_SAMPLE = SAMPLES[1];
export const GATE_SAMPLE = SAMPLES[3];

export interface Quote {
  text: string;
  /** Character positions, counted from 1. */
  from: number;
  to: number;
}

export interface StoryRow {
  id: DimensionId;
  label: string;
  /** What a generic assistant might assume. Our own example, checked to have no proof. */
  invented: string | null;
  confirmed: Quote[];
  unclear: Quote[];
}

/** A review by the built-in rules alone. */
export function reviewOffline(text: string): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, rulesOnly(text));
  const telemetry = { engine: "rules-only", vagueCount: vagueTerms.length, cached: false, latencyMs: 0, ...counts };
  return reduce(initialState, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}

export function storyRows(text: string): StoryRow[] {
  const items = reviewOffline(text).reviewed!.response.items;
  const invented = inventedFor(text);
  return DIMENSIONS.map(({ id, label }) => {
    const quotes = (status: string) =>
      items
        .filter((i) => i.dimension === id && i.status === status && i.span)
        .map((i) => ({ text: i.sourceQuote!, from: i.span![0] + 1, to: i.span![1] }));
    return { id, label, invented: invented[id], confirmed: quotes("Confirmed"), unclear: quotes("Unclear") };
  });
}

/** The first question of each priority, in the order they would be sent. */
export function topQuestions(text: string): QuestionRow[] {
  const rows = questionRows(reviewOffline(text));
  return rows.filter((q, i) => rows.findIndex((o) => o.priority === q.priority) === i);
}

/** The brief as its reader gets it, with a place in the message behind every line. */
export const sharedStory = () => sharedBrief(reviewOffline(STORY_SAMPLE.text))!;

/** The same brief with one line reworded, as if somebody had changed the link. Lines are counted across all parts. */
export function rewriteLine(brief: SharedBrief, index: number, text: string): SharedBrief {
  let at = 0;
  return { ...brief, parts: brief.parts.map((p) => ({ ...p, lines: p.lines.map((l) => (at++ === index ? { ...l, text } : l)) })) };
}

/** The message cut into its quoted phrases, each kept whole, and the single words between them. */
export function messagePieces(text: string, rows: StoryRow[]): Array<{ text: string; from: number; quoted: boolean }> {
  const quotes = rows.flatMap((row) => [...row.confirmed, ...row.unclear]).sort((a, b) => a.from - b.from);
  const pieces: ReturnType<typeof messagePieces> = [];
  let at = 0;
  const words = (end: number) => {
    for (const word of text.slice(at, end).matchAll(/\S+/g)) pieces.push({ text: word[0], from: at + word.index + 1, quoted: false });
  };
  for (const quote of quotes) {
    if (quote.from <= at) continue;
    words(quote.from - 1);
    pieces.push({ text: quote.text, from: quote.from, quoted: true });
    at = quote.to;
  }
  words(text.length);
  return pieces;
}

/** Short forms of the invented examples, for the claims that bounce off the gate in the hero. */
export const HERO_INVENTED = ["Five pages", "Online payments", "Budget of $2,500", "Launch in 4 weeks"];

export interface HeroPhrase {
  text: string;
  kind: "confirmed" | "unclear" | "invented";
  /** The line of the brief it belongs to, 0 to 6. */
  rail: number;
  /** Its first character, counted from 1. 0 for a guess, which is nowhere. */
  from: number;
}

/** The part of the brief each of those guesses would land in, 0 to 6. */
const GUESS_RAILS = [0, 1, 5, 3];

/** The phrases that travel in the hero, in reading order, with a guess after every second one. */
export function heroPhrases(rows: StoryRow[], invented: string[]): HeroPhrase[] {
  const real = rows
    .flatMap((row, rail) => [
      ...row.confirmed.map(({ text, from }) => ({ text, from, kind: "confirmed" as const, rail })),
      ...row.unclear.map(({ text, from }) => ({ text, from, kind: "unclear" as const, rail })),
    ])
    .sort((a, b) => a.from - b.from);
  return real.flatMap((entry, i): HeroPhrase[] => {
    const guess = i % 2 === 1 ? invented[(i - 1) / 2] : undefined;
    return guess ? [entry, { text: guess, from: 0, kind: "invented", rail: GUESS_RAILS[(i - 1) / 2] ?? 0 }] : [entry];
  });
}

/** Ready-made claims for the live gate. A real phrase brings up the message it came from. */
export const SANDBOX_CLAIMS: ReadonlyArray<{ claim: string; sample?: string; made?: boolean }> = [
  { claim: "booking form", sample: "case-2" },
  { claim: "next week if possible", sample: "case-2" },
  { claim: "Don't include a blog", sample: "case-4" },
  { claim: "$2,500 budget", made: true },
  { claim: "10-page site", made: true },
];

/** A made-up line with personal details, and what leaves the browser when PII Guard is on. */
export const PII_LINE = "Ask Asha, 98765 43210";
const PII_NAMES = ["Asha"];
export const piiStory = () => maskPII(PII_LINE, PII_NAMES);

export interface GateReading {
  verdict: Verdict;
  matches: number;
  span: Span | null;
  /** The stretch searched for words such as "don't", when the claim was found. */
  window: Span | null;
  /** The client's wording that rules the claim out. */
  trigger: (Pick<NegationTrigger, "distance" | "where"> & { cue: string; span: Span }) | null;
  /** Found, but the client is still weighing it up. */
  undecided: boolean;
  /** The client brings it up but does not ask for it: what a competitor has, or what is already there. */
  mentioned: boolean;
  /** Nothing but words such as "with a", which any message contains. */
  common: boolean;
}

/** The part of the brief a thrown claim flies at: the one that quotes those words, or else one that is still open. */
export function railOf(rows: StoryRow[], { span }: Pick<GateReading, "span">, claim: string): number {
  const quoted = span ? rows.findIndex((row) => [...row.confirmed, ...row.unclear].some((q) => q.from - 1 < span[1] && span[0] < q.to)) : -1;
  if (quoted >= 0) return quoted;
  const open = rows.flatMap((row, i) => (row.confirmed.length + row.unclear.length === 0 ? [i] : []));
  return open.length > 0 ? open[claim.length % open.length] : 0;
}

/** Puts one typed claim through the gate that every review uses. */
export const readClaim = (text: string, claim: string) => readResult(runAttack(text, customAttack(claim)));

/** The gate's answer as the readouts show it. */
export function readResult({ testedText: text, verdict, matches, item, words }: AttackResult): GateReading {
  const { span } = item;
  const found = span && verdict === "negated" ? createNegationGuard(text).trigger(span) : null;
  return {
    verdict,
    matches,
    span,
    trigger: found && { cue: text.slice(...found.cue), span: found.cue, distance: found.distance, where: found.where },
    undecided: item.reason === UNDECIDED,
    mentioned: item.reason === MENTIONED,
    common: matches === 0 && !hasSubstance(normalizeText(words.map((w) => w.word + w.gap).join("")).norm),
    window: span && [
      Math.max(span[0] - NEGATION_WINDOW, sentenceStart(text, span[0])),
      Math.min(span[1] + NEGATION_WINDOW, sentenceEnd(text, span[1])),
    ],
  };
}
