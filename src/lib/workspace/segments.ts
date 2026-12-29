import type { Replacement } from "../pii/masker";
import type { VagueTerm } from "../schema";
import type { EffectiveItem } from "./state";

export interface Segment {
  start: number;
  text: string;
  /** Items quoting this text, most specific first. */
  items: EffectiveItem[];
  vague: VagueTerm | null;
  /** Set when this text is a detail PII Guard can hide. */
  pii: Replacement | null;
}

/**
 * Cuts the message at every highlight edge, so overlapping highlights never nest or break.
 * A personal detail is never cut, because it is shown as one token.
 */
export function segmentText(
  text: string,
  items: EffectiveItem[],
  vagueTerms: VagueTerm[],
  pii: Replacement[] = [],
): Segment[] {
  const cited = items.filter((i) => i.span);
  const edges = [0, text.length, ...cited.flatMap((i) => i.span!), ...vagueTerms.flatMap((t) => [t.start, t.end])];
  const cuts = [
    ...new Set([
      ...edges.filter((at) => !pii.some((p) => at > p.start && at < p.end)),
      ...pii.flatMap((p) => [p.start, p.end]),
    ]),
  ].sort((a, b) => a - b);

  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    const touches = (from: number, to: number) => from < end && to > start;
    return {
      start,
      text: text.slice(start, end),
      items: cited
        .filter(({ span }) => touches(span![0], span![1]))
        .sort((a, b) => a.span![1] - a.span![0] - (b.span![1] - b.span![0])),
      vague: vagueTerms.find((t) => touches(t.start, t.end)) ?? null,
      pii: pii.find((p) => p.start === start) ?? null,
    };
  });
}

export type SegmentKind = "confirmed" | "unclear" | "vague" | "excluded";

/** What a piece of the message proves, or null for ordinary text. */
export function segmentKind({ items: [item], vague }: Pick<Segment, "items" | "vague">): SegmentKind | null {
  if (item?.exclusionFlag) return "excluded";
  if (vague) return "vague";
  if (!item) return null;
  return item.status === "Confirmed" ? "confirmed" : "unclear";
}

/** How much of the message is quoted by at least one item, as a whole percentage. */
export function citedShare(segments: Segment[]): number {
  let cited = 0;
  let total = 0;
  for (const { text, items } of segments) {
    total += text.length;
    if (items.length > 0) cited += text.length;
  }
  return total === 0 ? 0 : Math.round((cited / total) * 100);
}

/** Where a quote sits, counted from 1, and how many of its characters agree with the message. */
export function characterMatch(text: string, { span, sourceQuote }: Pick<EffectiveItem, "span" | "sourceQuote">) {
  if (!span || !sourceQuote) return null;
  const [start, end] = span;
  let matched = 0;
  for (let i = 0; i < sourceQuote.length; i++) if (text[start + i] === sourceQuote[i]) matched++;
  return { from: start + 1, to: end, matched, length: sourceQuote.length };
}
