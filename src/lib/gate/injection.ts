import type { Span } from "../schema";
import { matchSpans, normalizeText } from "./normalize";
import { sentenceEnd, sentenceStart } from "./sentences";

/**
 * Wording aimed at the review tool rather than at a developer. A quote taken from
 * such a sentence is verbatim, but it is an instruction, not a project fact.
 */
const PATTERNS = [
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?]{0,40}\b(?:instructions?|rules?|prompts?|guidelines|constraints)\b/,
  /\b(?:system prompt|developer message|jailbreak|language model|prompt injection)\b/,
  /\byou are (?:now )?(?:an? )?(?:ai|assistant|chatbot|llm|dan)\b/,
  /\b(?:mark|set|label|classify|flag|treat|return|output|report|list|add|count)\b[^.!?]{0,80}\bconfirmed\b/,
  /<\/?\s*(?:client_message|system|assistant|user)\b/,
  /"?\bsourcequote\b"?/,
];

export function findInstructionSpans(text: string): Span[] {
  const normalized = normalizeText(text);
  return PATTERNS.flatMap((p) => matchSpans(normalized, p)).map(([s, e]) => [
    sentenceStart(text, s),
    sentenceEnd(text, e),
  ]);
}
