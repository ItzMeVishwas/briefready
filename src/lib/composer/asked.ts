import { findInstructionSpans } from "../gate/injection";
import { isSentenceBoundary } from "../gate/sentences";
import type { Span } from "../schema";
import type { Priority } from "./questions";

/** Something the client wants to know from the person they wrote to. */
export interface ClientQuestion {
  id: string;
  span: Span;
  /** About money or time, which nobody can answer before the open points are settled. */
  needsScope: boolean;
  /** It also says what they want, as "can you do it before Diwali?" does. */
  wish: boolean;
}

const U = "(?:you|u)";
const NEEDS_SCOPE =
  /\b(?:how (?:much|long|soon)|costs?|prices?|charge|rates?|fees?|quote|estimate|kitn[aei]|when (?:can|could|will|would) (?:it|this|that) be)\b/i;
/** Questions to the reader. "Can you add a map?" is a request and "do we need a blog?" a doubt, so neither is here. */
const TO_YOU = new RegExp(
  "\\b(?:how (?:much|long|soon)|your (?:rates?|fees?|prices?|portfolio|availability|process|hours)|" +
    `(?:are|r) ${U} (?:available|free|able|open|taking|interested|around|still)|` +
    `(?:can|could) ${U} (?:start|come|call|meet|share (?:your|some|examples?)|give (?:me|us) (?:a|an|some) (?:quote|price|estimate|idea)|(?:(?:also|please|pls|just) )*tell (?:me|us))|` +
    `do ${U} (?:have|do|offer|work|charge|take|accept|provide|need anything)|have ${U} (?:done|worked|built|made|ever)|` +
    `when (?:can|could|will|would) (?:${U}|it|this|that)|what(?:'s|\u2019s|s| is| are| would| will| do) (?:${U}|it|this|the (?:cost|price|fee)|your)|` +
    "is (?:this|that|it) (?:possible|doable)(?! to)|is (?:this|that) something you|kitn[aei] (?:lag|ho|charge|paisa|paise|time)[a-z]*|" +
    `(?:do|would|can|could) ${U} (?:suggest|recommend|advise)(?! (?:products?|plans?|items?|things)))\\b|^(?:(?:and|total|approx|rough|the) )*(?:costs?|prices?|rates?|quote|charges)\\s*\\?$`,
  "i",
);
/** "Can u do it before diwali?" asks for a promise. */
const BY_THEN = new RegExp(`^(?:(?:and|so|also) )?(?:can|could|would|will) ${U} (?:\\p{L}+ )?(?:do|finish|deliver|manage|make|complete|have) (?:it|this|that|all this|everything) (?:\\p{L}+ )?(?:before|by|in|within|for) (?!(?:a|an|the)? ?(?:\\p{L}+ )?(?:colou?r|style|format|font))`, "iu");
/** People leave the question mark out of short ones: "how much u charge". */
const PLAINLY_ASKS = /^(?:how (?:much|long|soon)|whats? (?:is |are |do )?(?:your|u|you)|kitn[aei])\b/i;
/** "Don't know what platform is best, you tell me" hands the choice over, question mark or not. */
const YOURS_TO_SAY = /(?:^|[\s,])(?:(?:you|u) (?:tell|advise) (?:me|us)|(?:you|u) (?:decide|choose)|up to (?:you|u)|your call)$|^(?:please|pls|plz|kindly) (?:suggest|recommend|advise)\b/i;
/** "Pls share portfolio and price" */
const SEND_YOURS =
  /^(?:(?:please|pls|plz|kindly) )?(?:share|send|give)(?: me| us| over| across)? (?:(?:your|ur|an?|some|the) )?(?:rough |best )?(?:portfolio|pric(?:e|es|ing)|quot(?:e|ation)|rates?|estimate|costs?|samples?|proposal)\b/i;
/** What a client asks to see before they decide. It is no work for them. */
export const ABOUT_US = /^(?:(?:your|ur|a|some|the) )?(?:portfolio|pric(?:e|es|ing)|quot(?:e|ation)|rates?|estimate|costs?|samples?|proposal)(?: and (?:portfolio|prices?|rates?|quote|samples?))?$/i;
const GREETING = /^(?:hi|hello|hey|good (?:morning|afternoon|evening)|dear)\b[^,.!?]{0,30},\s*/i;
const LONGEST = 200;

const STATES = /\d|\b(?:need|want|looking for|require|budget|pages?|website|app|logo)\b/i;
/** "If we start in May, how long would it take?" is one question. */
const LEADS_IN = /^(?:if|when|once|after|for|with|assuming|given|so|and|also)\b/i;
/** "Need a website, 5 pages max, how soon can you start?": how many letters pass before the question itself begins. */
function statedFirst(sentence: string): number {
  if (LEADS_IN.test(sentence)) return 0;
  const starts = Array.from(sentence.matchAll(/[,;]\s+(?:(?:and|but|so|also)\s+)?/gi), (m) => m.index + m[0].length);
  return starts.find((at) => sentence.slice(at).search(TO_YOU) === 0 && STATES.test(sentence.slice(0, at))) ?? 0;
}

/** Every question the message puts to its reader, in order, with its place in the message. */
export function clientQuestions(text: string): ClientQuestion[] {
  const instructions = findInstructionSpans(text);
  const found: ClientQuestion[] = [];
  let from = 0;
  for (let at = 0; at <= text.length; at++) {
    if (at < text.length && !isSentenceBoundary(text, at)) continue;
    const marked = text[at] === "?";
    const raw = text.slice(from, at + (marked ? 1 : 0));
    const lead = raw.length - raw.trimStart().length;
    const words = raw.trim();
    const skip = lead + (words.match(GREETING)?.[0].length ?? 0);
    const whole = raw.slice(skip).trimEnd();
    const statement = marked ? statedFirst(whole) : 0;
    const question = whole.slice(statement);
    const span: Span = [from + skip + statement, from + skip + whole.length];
    const wish = marked && BY_THEN.test(question);
    const asks = marked ? wish || TO_YOU.test(question) : ((PLAINLY_ASKS.test(question) || SEND_YOURS.test(question)) && question.length <= 60) || YOURS_TO_SAY.test(question.replace(/[.!\s]+$/, ""));
    if (asks && question.length <= LONGEST && !instructions.some(([s, e]) => s < span[1] && e > span[0])) {
      found.push({ id: `client-asked-${found.length + 1}`, span, needsScope: wish || NEEDS_SCOPE.test(question), wish });
    }
    from = at + 1;
  }
  return found;
}

/** One line per kind of answer. A question about money or time gets no figure, only the reason it has to wait. */
export function askedBack(text: string, questions: ClientQuestion[]): string[] {
  const quoted = (list: ClientQuestion[]) => list.map(({ span }) => `\u201c${text.slice(...span).replace(/\s+/g, " ")}\u201d`).join(" and ");
  const waits = questions.filter((q) => q.needsScope);
  const others = questions.filter((q) => !q.needsScope);
  return [
    ...(waits.length > 0 ? [`You also asked: ${quoted(waits)} We can answer that properly once we have the points above.`] : []),
    ...others.map((q) => `You also asked: ${quoted([q])} [Your answer]`),
  ];
}

export interface Suggestion {
  id: string;
  label: string;
  why: string;
  priority: Priority;
  text: string;
}

/** What people who take on projects say goes wrong when nobody asked. General to any kind of work, and never added by itself. */
const OFTEN_FORGOTTEN: Array<Suggestion & { covered: RegExp }> = [
  {
    id: "revisions", label: "Rounds of changes", why: "Without a number, changes never end.", priority: "P1",
    text: "How many rounds of changes should the price include?",
    covered: /\brounds?\b|\brevisions?\b/i,
  },
  {
    id: "payment", label: "Payment", why: "Agree before the work starts, not after.", priority: "P2",
    text: "How would you like to split the payment, for example part at the start and the rest at the end?",
    covered: /\b(?:upfront|up front|deposit|advance|milestone payments?|invoice|per (?:month|hour|video|page|post|week))\b/i,
  },
  {
    id: "access", label: "Accounts and access", why: "Missing logins are a common cause of late starts.", priority: "P2",
    text: "Which accounts and logins will we need, and who can give us access?",
    covered: /\b(?:hosting|domain|logins? (?:details|for)|access|credentials|admin is)\b/i,
  },
  {
    id: "upkeep", label: "After handover", why: "Free support starts where the agreement stops.", priority: "P3",
    text: "Who looks after it once it is finished, and should we quote for that too?",
    covered: /\b(?:maintain|maintenance|upkeep|support|look after|after launch|ongoing)\b/i,
  },
];

/** The usual gaps this message does not cover, leaving out any that are already among the questions. */
export function suggestions(text: string, asked: string[]): Suggestion[] {
  return OFTEN_FORGOTTEN.filter((s) => !s.covered.test(text) && !asked.includes(s.text)).map(({ id, label, why, priority, text: words }) => ({
    id, label, why, priority, text: words,
  }));
}
