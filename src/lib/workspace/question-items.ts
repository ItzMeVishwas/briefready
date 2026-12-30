import { findQuoteSpans } from "../gate/verifier";
import type { ReviewItem } from "../schema";

/** The review items whose words a question quotes, so pointing at the question can light them in the message. */
export function questionItems(question: string, items: ReviewItem[]): string[] {
  const quoted = Array.from(question.matchAll(/"([^"]+)"/g), (m) => m[1]);
  return items
    .filter(({ span, sourceQuote }) => span && sourceQuote && quoted.some((words) => findQuoteSpans(sourceQuote, words).length > 0))
    .map((i) => i.id);
}
