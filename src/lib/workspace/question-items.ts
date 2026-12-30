import type { EffectiveItem } from "./state";

/** The review items whose words a question quotes, so pointing at the question can light them in the message. */
export function questionItems(question: string, items: EffectiveItem[]): string[] {
  return items
    .filter((i) => i.span && i.sourceQuote && question.includes(`"${i.sourceQuote.replace(/\s+/g, " ")}"`))
    .map((i) => i.id);
}
