import { DIMENSIONS, type DimensionId } from "../dimensions";
import { withoutModel } from "../fallback/asks";
import { buildReview } from "../review";
import type { Status } from "../schema";

export interface FirstLook {
  parts: Array<{ id: DimensionId; label: string; status: Status; quotes: Array<{ text: string; status: Status; excluded: boolean }> }>;
  /** Parts the message says something about. */
  touched: number;
}

/**
 * What the built-in rules read in a message while it is still in the box. They run in the browser, so nothing is sent.
 * The words go through the same gate as an AI's claims. The full review reads deeper, so this is only a first look.
 */
export function firstLook(text: string): FirstLook | null {
  if (!text.trim()) return null;
  const { items } = buildReview(text, withoutModel(text));
  const parts = DIMENSIONS.map(({ id, label }): FirstLook["parts"][number] => {
    const quotes = items
      .filter((i) => i.dimension === id && i.sourceQuote)
      .map((i) => ({ text: i.sourceQuote!.replace(/\s+/g, " "), status: i.status, excluded: i.exclusionFlag }));
    return { id, label, quotes, status: quotes.length === 0 ? "Missing" : quotes.some((q) => q.status === "Confirmed") ? "Confirmed" : "Unclear" };
  });
  return { parts, touched: parts.filter((p) => p.quotes.length > 0).length };
}
