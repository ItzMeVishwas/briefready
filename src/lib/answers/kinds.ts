import type { AskedAbout } from "../composer/questions";
import { WHO_USES_IT } from "../composer/questions";
import { exampleForQuestion } from "../composer/work";
import type { DimensionId } from "../dimensions";

export type AnswerForm = "text" | "date" | "choice";

/** What a question asks for, told from its id. The id is ours, so a link can never change what an answer is taken for. */
export interface Kind {
  form: AnswerForm;
  /** Where the answer belongs when the question is about nothing the client wrote. */
  part: DimensionId;
  /** What makes it an answer at all. */
  needs?: "day" | "amount" | "reference";
  /** It says what the client's own words mean, so both stay. Otherwise it takes their place. */
  explains?: true;
  /** It names something to build, so it belongs on the checklist. */
  work?: true;
  /** What stands before the answer in the brief, where the answer alone would not be understood. */
  lead?: (words: string) => string;
  /** The lead repeats the client's own words, so without them there is no lead. */
  repeats?: true;
}

const curly = (words: string) => words.replace(/"([^"]*)"/g, "\u201c$1\u201d");
const means = (words: string) => `${curly(words)} ${words.includes('" and "') ? "mean" : "means"}`;

const KINDS: Record<string, Kind> = {
  "deliverables-missing": { form: "text", part: "deliverables", work: true },
  "deliverables-pages": { form: "text", part: "deliverables", explains: true, work: true, lead: () => "Pages" },
  "features-missing": { form: "text", part: "features", work: true },
  /** The same part for work nobody clicks on: where it is used, or what it has to show. Nothing there is a thing to build. */
  "use-missing": { form: "text", part: "features" },
  "content-missing": { form: "text", part: "content" },
  "responsibilities-missing": { form: "text", part: "responsibilities" },
  "constraints-missing": { form: "text", part: "constraints", needs: "amount", lead: () => "Budget" },
  "budget-vague": { form: "text", part: "constraints", needs: "amount", lead: () => "Budget" },
  "budget-guess": { form: "text", part: "constraints", needs: "amount", lead: () => "Budget" },
  "done-missing": { form: "text", part: "done" },
  "timeline-missing": { form: "date", part: "timeline", needs: "day" },
  "timeline-unclear": { form: "date", part: "timeline", needs: "day" },
  comparison: { form: "text", part: "features", explains: true, work: true, repeats: true, lead: (words) => `From ${curly(words)}, first` },
  "scope-vague": { form: "text", part: "constraints", explains: true, repeats: true, lead: (words) => `Left out to keep it ${curly(words)}` },
  "style-alike": { form: "text", part: "done", explains: true, repeats: true, lead: (words) => `Liked about ${curly(words)}` },
  "style-easy": { form: "text", part: "done", explains: true, repeats: true, lead: means },
  "style-unmeasured": { form: "text", part: "done", explains: true, repeats: true, lead: (words) => `${curly(words)} is measured by` },
  "style-vague": { form: "text", part: "done", needs: "reference", explains: true, repeats: true, lead: means },
  exclusions: { form: "choice", part: "features" },
  "left-out": { form: "choice", part: "features" },
  "left-out-plain": { form: "choice", part: "features" },
  "not-ours": { form: "choice", part: "features" },
  wanted: { form: "choice", part: "features" },
  "moved-from": { form: "text", part: "content", explains: true, repeats: true, lead: (words) => `To bring over from ${curly(words)}` },
};

/** The questions people add from "Often left out of a brief". */
const ADDED: Array<{ asks: RegExp; part: DimensionId; lead: string }> = [
  { asks: /^How many rounds of changes\b/, part: "constraints", lead: "Rounds of changes" },
  { asks: /^How would you like to split the payment\b/, part: "constraints", lead: "Payment" },
  { asks: /^Which accounts and logins\b/, part: "responsibilities", lead: "Accounts and access" },
  { asks: /^Who looks after it once it is finished\b/, part: "responsibilities", lead: "After handover" },
];

export function kindOf(id: string, question = ""): Kind {
  if (KINDS[id]) return KINDS[id];
  if (id.startsWith("unclear-")) return { form: "text", part: "constraints", explains: true, work: true, repeats: true, lead: curly };
  const added = ADDED.find((a) => a.asks.test(question));
  return { form: "text", part: added?.part ?? "constraints", lead: () => added?.lead ?? question.trim() };
}

/** Whether a question is one of the app's own, so that a bare "yes" says nothing. A question the user wrote may be asking for just that. */
export const isOwn = (id: string) => id in KINDS || id.startsWith("unclear-");
/** The same, with the questions people picked from the app's list. */
export const isKnown = (id: string, question: string) => isOwn(id) || ADDED.some((a) => a.asks.test(question));

/** The answer as one line of the brief. The words are the client's. Only the lead before them and the first capital are ours. */
export function answerLine(id: string, question: string, text: string, asked?: Pick<AskedAbout, "words">): string {
  const words = text.trim().replace(/\s*\n\s*/g, "; ").replace(/\s+/g, " ");
  const { lead: leadOf, repeats } = kindOf(id, question);
  const lead = repeats && !asked?.words ? "" : leadOf?.(asked?.words ?? "").trim();
  // An address such as "aesop.com" keeps its small letter.
  if (!lead || REFUSES.test(words)) return words.replace(/^\p{Ll}(?=[\p{L}'\u2019-]*(?:[\s,;]|$))/u, (first) => first.toUpperCase());
  return `${lead}${/[?:.!]$/.test(lead) ? "" : ":"} ${words}`;
}

/** An answer that only turns something down. It reads as it stands, and is never a thing to build. */
export const REFUSES = /^(?:no|none|nothing|nope|not|don['\u2019]?t|do not|without|skip|never|leave out)\b/i;

const EXAMPLES: Record<string, string> = {
  "deliverables-missing": "a four-page website, a logo and 500 flyers",
  "deliverables-pages": "Home, Services, Prices, Contact",
  "features-missing": "book a table and see the menu",
  "moved-from": "all 120 products with their photos",
  "content-missing": "the logo and photos are ready, the text is not",
  "responsibilities-missing": "I send the photos, Asha approves everything",
  "constraints-missing": "up to $2,000, and it has to run on WordPress",
  "budget-vague": "up to $2,000",
  "budget-guess": "yes, up to $2,000",
  "scope-vague": "no shop and no members area for now",
  comparison: "booking and the map, the rest can come later",
  "style-vague": "aesop.com, because it is calm",
  "style-alike": "the big photos and the quiet colours",
  "style-easy": "change prices and opening hours",
  "style-unmeasured": "on the first page for \u201csalon in Pune\u201d",
  "done-missing": "when a test booking arrives in my inbox",
};
const OF_QUESTION: Array<[RegExp, string]> = [
  [new RegExp(`^${WHO_USES_IT.replace(/[?]/g, "\\?")}`), "customers book a slot, and staff accept or move it"],
  [/"(?:fast|quick)er"\. How will you measure/i, "the first screen shows within 2 seconds on a phone"],
];
/** What a useful answer looks like, shown in the empty box. The wording of a question says more than its id. */
export function exampleFor(id: string, question = "") {
  const example = exampleForQuestion(question) ?? OF_QUESTION.find(([asks]) => asks.test(question))?.[1] ?? EXAMPLES[id];
  return example ? `For example: ${example}` : "A few words are enough";
}
