import type { Span } from "../schema";
import { normalizeText } from "./normalize";
import { sentenceEnd, sentenceStart } from "./sentences";

const OPENS =
  "maybe|perhaps|possibly|might (?:want|need|add|like|have)|(?:think|thinking|talk|talking|chat) (?:about|of)|discuss|(?:opinion|advice|thoughts) (?:on|about)|considering|unsure (?:about|of|if|whether)|" +
  "undecided (?:on|about|if|whether)|(?:haven'?t|have not|hasn'?t|has not|yet to) decided? (?:on|about|if|whether)|" +
  "(?:do|would|will) (?:we|i) (?:really |even |actually )?(?:need|want)|should (?:we|i) (?:have|add|include|get|do|build|make)";
/** Words that start a new thought, so the doubt no longer covers what follows. */
const NEW_THOUGHT = "but|we|i|you|it|they|is|are|please|then|so|also|definitely";

/** "Maybe a gallery or a blog": the doubt covers a short run of words after it. */
const BEFORE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${OPENS})\\s+(?:(?!(?:${NEW_THOUGHT})(?![\\p{L}]))[\\p{L}\\p{N}'-]+[\\s,/]+){0,6}$`, "u");
/** "A blog, maybe", "the blog can wait", "a forum for later". */
const AFTER =
  /^\s*,?\s*(?:(?:maybe|perhaps|possibly)\s*$|at some point|some ?day\b|one day\b|eventually\b|down the (?:line|road)|(?:until|till) later|(?:for )?later\b(?! than)|(?:can|could) wait\b|as (?:a |an )?(?:maybe|option|nice[- ]to[- ]have)|(?:is|are|would be|as) (?:a |an )?nice[- ]to[- ]have|is optional\b|if (?:there'?s|there is|we have|you have) (?:time|budget|room))/u;

/** Whether the client is still weighing this up. An open question is not a decision, so it can never be Confirmed. */
export function isUndecided(text: string, [start, end]: Span): boolean {
  return (
    BEFORE.test(normalizeText(text.slice(sentenceStart(text, start), start)).norm) ||
    AFTER.test(normalizeText(text.slice(end, sentenceEnd(text, end))).norm)
  );
}
