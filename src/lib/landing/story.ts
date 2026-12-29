import { DIMENSIONS, type DimensionId } from "../dimensions";
import { rulesOnly } from "../fallback/rulesOnly";
import { NEGATION_WINDOW } from "../gate/negation";
import { sentenceEnd, sentenceStart } from "../gate/sentences";
import { maskPII } from "../pii/masker";
import { customAttack, runAttack, type Verdict } from "../redteam/attacks";
import { inventedFor } from "../redteam/invented";
import { buildReview } from "../review";
import { SAMPLES } from "../samples";
import type { Span } from "../schema";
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

function reviewOffline(text: string): WorkspaceState {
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

/** A made-up line with personal details, and what leaves the browser when PII Guard is on. */
export const PII_LINE = "Ask Asha, 98765 43210";
export const PII_NAMES = ["Asha"];
export const piiStory = () => maskPII(PII_LINE, PII_NAMES);

export interface GateReading {
  verdict: Verdict;
  matches: number;
  span: Span | null;
  /** The stretch searched for words such as "don't", when the claim was found. */
  window: Span | null;
}

/** Puts one typed claim through the gate that every review uses. */
export function readClaim(text: string, claim: string): GateReading {
  const { verdict, matches, item } = runAttack(text, customAttack(claim));
  const { span } = item;
  return {
    verdict,
    matches,
    span,
    window: span && [
      Math.max(span[0] - NEGATION_WINDOW, sentenceStart(text, span[0])),
      Math.min(span[1] + NEGATION_WINDOW, sentenceEnd(text, span[1])),
    ],
  };
}
