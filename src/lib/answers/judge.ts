import type { DimensionId } from "../dimensions";
import { dateKey } from "../gate/dates";
import { findInstructionSpans } from "../gate/injection";
import { scanAmbiguity, vagueCause } from "../scanner/ambiguity";
import type { VagueCategory } from "../schema";
import { asksBack, onlyADay, saysTooLittle } from "./fits";
import { isKnown, isOwn, kindOf } from "./kinds";

export interface Verdict {
  /** Never Missing: something was answered. */
  status: "Confirmed" | "Unclear";
  /** Why it is not enough, for the person writing the brief. */
  reason: string | null;
  /** The same for the client, as the question that would help. */
  nudge: string | null;
  /** The word that is too open, when there is one. */
  term: string | null;
}

const CLEAR: Verdict = { status: "Confirmed", reason: null, nudge: null, term: null };
const open = (reason: string, nudge: string, term: string | null = null): Verdict => ({ status: "Unclear", reason, nudge, term });

const BARE = /^(?:yes|yeah|yep|no|nope|ok(?:ay)?|sure|fine|good|correct|right|maybe|idk|haan|ha)[\s.!]*$/i;
const UNDECIDED =
  /\b(?:maybe|perhaps|possibly|not (?:really |so )?sure|unsure|undecided|don['\u2019]?t know|do not know|idk|dunno|no (?:idea|clue)|not (?:been )?decided|(?:haven['\u2019]?t|have not) (?:really )?thought|i (?:guess|suppose)|probably|hopefully|tbd|to be decided|(?:haven['\u2019]?t|have not|not yet) decided|let me (?:check|think|ask)|will (?:let you know|check|think about it)|depends)\b/i;
const LEFT_TO_YOU = /\b(?:up to (?:you|u)|(?:you|u) decide(?! (?:on|about|the|which|whether)\b)|(?:your|ur) (?:call|choice)|whatever (?:you|u) (?:think|like|suggest|want|prefer|feel)|as (?:you|u) (?:like|think|want)|surprise (?:me|us)|(?:aap|tum) (?:hi )?(?:decide|dekh|bata))\b|^(?:(?:you|u) (?:can )?(?:choose|pick))[\s.!]*$/i;
/** "When it looks good": nobody can tell when that is. "When Asha is happy with the three test orders" can be checked. */
const HAPPY_END =
  /^(?:(?:when|once|if|after|whenever|as soon as) )?(?:(?:it|that|this|everything|all|(?:the|my|our) (?:site|website|work|design|page|logo|app|result))(?:['\u2019]?s| is| are| looks?| feels?| seems?)|(?:i|we|he|she|they|(?:the|my|our) (?:wife|husband|partner|boss|owner|manager|client|team|family|sister|brother|mother|mum|mom|father|dad|son|daughter|friends?|cousin))(?:['\u2019]?(?:m|re|s)| am| are| is)?(?: feels?)?) (?:(?:all|really|very|so|just|totally|finally) )*(?:good|great|nice|fine|right|perfect|ok(?:ay)?|cool|amazing|happy|satisfied|pleased|(?:like|love)s? it)(?: (?:with (?:it|everything|the (?:result|work|design|site|look))|to (?:me|us)|enough))*[\s.!]*$/i;
/** "When Karen is happy" */
const SOMEBODY_HAPPY = /^(?:when|once|if|after|as soon as) (?:every ?(?:one|body)|we all|[\p{L}]+)(?:['\u2019]?s| is| are) (?:(?:all|really|very|totally) )*(?:happy|satisfied|pleased)(?: with (?:it|everything|the [\p{L}]+))?[\s.!]*$/iu;
/** "Asap", to a question that is not about a day. */
const ONLY_SOON = /^(?:(?:please|pls) )?(?:asap|as soon as (?:possible|you can)|soon|quickly|urgent(?:ly)?|right away)(?: (?:please|pls))?[\s.!]*$/i;
/** "The usual ones" */
const THE_USUAL = /^(?:(?:just|only) )?(?:the )?(?:(?:usual|normal|standard|basic|regular|typical)(?: (?:ones?|stuff|things?|pages?|features?))?|basics)[\s.!]*$/i;
/** "Whatever works", "as many as needed": an answer in form, with no end to it. */
const NO_END =
  /^(?:(?:just|honestly|really) )?(?:whatever(?: (?:works|goes|fits|it takes|(?:is|you|we) (?:best|needed|necessary|easiest|fine|good|normal|need)))?|any(?:thing|\s?one)?(?: (?:is |will )?(?:works?|goes|fine|good|ok(?:ay)?|do))?|as (?:many|much|long|often) as (?:is |are )?(?:it takes|needed|necessary|required|possible|we (?:need|want|like))|no (?:real |fixed )?limits?|unlimited|limitless|endless)[\s.!]*$/i;
const NO_DATE = /\b(?:no (?:fixed |hard |real |set )?(?:deadline|date|rush|hurry)|not (?:in a (?:hurry|rush)|urgent))\b/i;
/** "You wrote \u201cby next week\u201d. Which exact date is that?" can only be answered with a date. */
const ASKS_FOR_A_DAY = /\b(?:which|what) (?:exact )?(?:date|day)\b/i;
const AMOUNT = /\d|\b(?:lakhs?|crores?|thousand|hundred|million)\b/i;
/** A website, something in quotation marks, a colour code or a name with its capital letter. */
const REFERENCE = /[\p{L}\p{N}-]+\.(?:[a-z]{2,})(?![\p{L}])|https?:|#[0-9a-f]{3,6}\b|["\u201c][^"\u201d]+["\u201d]|(?<!^)(?<![.!?]\s)\b\p{Lu}[\p{L}\p{N}]+/u;

const NUDGE: Record<VagueCategory, string> = {
  style: "looks different to everyone. Which website, photo or colour gets it right?",
  scope: "has no size yet. What can be left out?",
  comparison: "does a lot of things. Which of them do you need on day one?",
  urgency: "means a different day to everyone. Which date would still be fine?",
  "soft-date": "could be several days. Which date should we plan for?",
  budget: "is different for everyone. What is the most you want to spend?",
};
/** "A few", "something like" and "etc" leave open how many, which one and what else. Only "simple" leaves open what to cut. */
const SIZES: Array<[RegExp, string]> = [
  [/^(?:a few|a couple of|not too many)/i, "could be two or ten. How many is it?"],
  [/^(?:something like|some kind of)/i, "could be many things. Which one do you mean?"],
  [/^(?:etc|and so on|and more)/i, "leaves the rest open. What else belongs on the list?"],
];
const nudgeFor = (term: string, category: VagueCategory) => (category === "scope" && SIZES.find(([is]) => is.test(term))?.[1]) || NUDGE[category];

/**
 * Whether an answer is enough to plan on, by the rules the client's message went through: no open words, no doubt,
 * and no text meant for an AI. The client sees the same verdict while typing, so a vague answer can be made exact at once.
 */
export function judgeAnswer(id: string, answer: string, question = ""): Verdict {
  const text = answer.trim();
  const { needs, form, part } = kindOf(id, question);
  if (form === "choice") return CLEAR;
  if (!/[\p{L}\p{N}]/u.test(text)) return open("There are no words in this answer.", "Can you say it in a few words?");
  if (findInstructionSpans(text).length > 0) return open("This reads like an instruction to an AI, not like an answer.", "Can you answer the question in your own words?");
  if (isOwn(id) && BARE.test(text)) return open(`\u201c${text}\u201d does not answer the question.`, "Can you say a little more?", text);
  if (isKnown(id, question) && asksBack(text)) return open("The client asks something here, instead of answering.", "This is a question. Can you write your answer here, and ask that in a message?");
  if (LEFT_TO_YOU.test(text)) return open("The client leaves this to you. Suggest something and let them approve it.", "That is fine. You will get a suggestion to approve.");
  const doubt = text.match(UNDECIDED);
  if (doubt) return open("The client has not decided on this.", "Still thinking? Choose \u201cNot sure yet\u201d, and it stays open.", doubt[0]);
  if (part === "done" && (HAPPY_END.test(text) || SOMEBODY_HAPPY.test(text))) return open("Nobody can check this, so nobody can say when the work is done.", "What will you check, and who gives the final yes?", text);
  if (NO_END.test(text)) return open("This sets no limit, so it cannot be planned or priced.", "Can you say which ones, or how many?", text);
  if (THE_USUAL.test(text)) return open(`\u201c${text}\u201d means something else to everyone.`, "Which ones? Can you name them?", text);
  if (needs === "day" && NO_DATE.test(text)) return CLEAR;
  if (needs !== "day" && isKnown(id, question) && !ASKS_FOR_A_DAY.test(question) && ONLY_SOON.test(text)) return open("This answer is about when, not about what was asked.", "This is about when, and the question is about something else. Can you read it again?");
  if (needs !== "day" && isKnown(id, question) && !ASKS_FOR_A_DAY.test(question) && onlyADay(text)) return open("There is only a date in this answer.", "This is a date, and the question is about something else. Can you read it again?");

  // Naming another product is what a question about taste asks for, and "like Uber" is what the other question is about.
  const names = needs === "reference" || id === "comparison" || id.startsWith("style-");
  const vague = scanAmbiguity(text).filter((t) => !(names && (t.category === "comparison" || /^(?:just |something )?(?:like|similar to) /i.test(t.term))));
  const shown = needs === "reference" && REFERENCE.test(text) ? [] : vague;
  if (shown.length > 0) {
    const [{ term, category }] = shown;
    return open(`\u201c${term}\u201d: ${vagueCause(shown[0])}`, `\u201c${term}\u201d ${nudgeFor(term, category)}`, term);
  }
  if (needs === "day" && (dateKey(text)?.kind ?? "weekday") === "weekday") return open("There is no calendar date in this answer.", "Which day of which month?");
  if (needs === "amount" && !AMOUNT.test(text)) return open("There is no amount in this answer.", "Can you give a number, even a rough upper limit?");
  if (needs === "reference" && !REFERENCE.test(text) && text.split(/\s+/).length < 4) return open("There is no example in this answer.", "Which website, photo or colour gets it right?");
  if (!needs && isKnown(id, question) && saysTooLittle(text, part === "responsibilities")) return open("This says too little to plan on.", "Can you say it in a full sentence?");
  return CLEAR;
}

/** Where an answer belongs: with the words it is about, or else where the question says. */
export const partOf = (id: string, question: string, about: Array<{ dimension: DimensionId }>): DimensionId => about[0]?.dimension ?? kindOf(id, question).part;
