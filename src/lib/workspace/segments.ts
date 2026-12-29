import type { VagueTerm } from "../schema";
import type { EffectiveItem } from "./state";

export interface Segment {
  start: number;
  text: string;
  /** Items quoting this text, most specific first. */
  items: EffectiveItem[];
  vague: VagueTerm | null;
}

/** Cuts the message at every highlight edge, so overlapping highlights never nest or break. */
export function segmentText(text: string, items: EffectiveItem[], vagueTerms: VagueTerm[]): Segment[] {
  const cited = items.filter((i) => i.span);
  const cuts = [
    ...new Set([0, text.length, ...cited.flatMap((i) => i.span!), ...vagueTerms.flatMap((t) => [t.start, t.end])]),
  ].sort((a, b) => a - b);

  return cuts.slice(0, -1).map((start, i) => {
    const end = cuts[i + 1];
    return {
      start,
      text: text.slice(start, end),
      items: cited
        .filter(({ span }) => span![0] <= start && span![1] >= end)
        .sort((a, b) => a.span![1] - a.span![0] - (b.span![1] - b.span![0])),
      vague: vagueTerms.find((t) => t.start <= start && t.end >= end) ?? null,
    };
  });
}
