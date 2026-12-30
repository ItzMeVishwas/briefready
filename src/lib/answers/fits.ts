import { dateKey } from "../gate/dates";

/**
 * Whether the words could answer the question at all, by their form: they are not a question back, not only a date where
 * none was asked for, and a very short answer holds at least one word that belongs to a project. What an answer means is
 * not checked. A longer answer that is beside the point passes, and is there for the freelancer to read.
 */

const ASKS = /^(?:(?:and|but|so|ok|hi|hey)[\s,]+)*(?:how (?:much|long|many|soon|do|does|can|will|would)|what (?:is|are|do|does|will|would|if|about)|what['\u2019]s|(?:can|could|will|would|do|did|are) (?:you|u)|is (?:it|that|this|there)|kitna|kitne|kab|kya)(?![\p{L}])/iu;
/** Every sentence of it asks something. "Up to $2,000, is that ok?" gives an answer first. */
export function asksBack(text: string): boolean {
  if (!ASKS.test(text)) return false;
  return !/[.!\n]\s*\S/.test(text.replace(/[.!?\s]+$/, ""));
}

const DAY = /\b(?:the )?\d{1,2}(?:st|nd|rd|th)\b/gi;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?";
const DATES = new RegExp(`\\b(?:${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH})(?![a-z])(?:,?\\s*\\d{4})?|\\b\\d{1,4}[-/.]\\d{1,2}[-/.]\\d{1,4}\\b|\\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\\b`, "gi");
const AROUND_A_DAY =
  /\b(?:on|by|before|until|till|from|in|to|at|for|the|of|and|or|next|this|that|it|is|are|was|be|would|will|should|can|could|do|works?|fine|ok(?:ay)?|good|great|perfect|please|yes|sure|latest|fixed|me|us|we|i|day|date|around|about|maybe|then|also)\b/gi;
export function onlyADay(text: string): boolean {
  if (!dateKey(text) && !new RegExp(DAY.source, "i").test(text)) return false;
  return !/[\p{L}\p{N}]/u.test(text.replace(DATES, " ").replace(DAY, " ").replace(AROUND_A_DAY, " "));
}

/** The words of a project, in English and in Hindi written with Latin letters. Endings are left open. */
const STEMS = [
  // Things to make, and what is on them.
  "web|website|webpage|payment|site|page|home|landing|about|contact|service|pric|galler|blog|news|faq|team|testimonial|review|shop|store|cart|checkout|catalog|menu|map|hour|calendar|book|appointment|reserv|form|search|filter|login|log in|sign|account|dashboard|admin|chat|language|translat|hindi|english|dark|mode",
  "app|tool|bot|plugin|api|integrat|automat|sheet|excel|data|export|import|report|remind|notif|alert|email|mail|sms|whatsapp|telegram|social|instagram|insta|facebook|youtube|tiktok|linkedin|twitter|spotify|google|wordpress|shopify|wix|figma|canva|ios|android|phone|mobile|tablet|desktop|seo|domain|host|server",
  "pay|cod|invoice|order|deliver|ship|product|item|stock|ticket|event|rsvp|member|subscri|course|class|lesson|quiz|game|recipe|profile|directory|list|vote|poll|donat|coupon|discount|offer|loyalty|referral|job|career|portfolio|project|case stud",
  "logo|icon|illustrat|banner|poster|flyer|leaflet|brochure|card|packag|label|sticker|stall|sign|invitation|letterhead|slide|deck|presentation|print|colou?r|font|style|brand|guide|template|t-?shirt|mug|merch",
  "photo|pic|image|video|film|footage|clip|reel|animation|audio|music|sound|song|podcast|episode|recording|voice|subtitle|caption|script",
  "text|copy|word|article|post|content|description|draft|document|doc|pdf|svg|png|jpe?g|psd|ai file|file|folder|drive|dropbox|note|fact|link|sketch|artwork|drawing|material|sample|example|size|format|feature|function|button|section|layout|design",
  // Who does it, and what they do.
  "me|myself|us|ourselves|my|our|owner|founder|manager|boss|partner|wife|husband|sister|brother|mother|father|mum|mom|dad|son|daughter|friend|colleague|assistant|staff|client|customer|user|visitor|student|teacher|parent|patient|doctor|director|principal|trustee|board|committee|marketing|sales|accountant|lawyer|office|company|agency|developer|designer|writer|photographer",
  "i will|i can|i do|we will|we do|you|he|she|they|someone|everyone|nobody|send|provid|suppl|writ|make|take|shoot|record|creat|build|edit|approv|check|decid|confirm|handle|manag|upload|download|share|buy|sell|order|read|see|view|browse|find|call|message|register|add|chang|updat|delet|track|compar|ask|answer|help|learn|play|watch|listen|scroll|click|load|run|show|install|collect|choose|pick",
  // How it stands, and how one knows it is finished.
  "ready|done|finish|complet|live|launch|open|publish|test|work|fast|error|bug|crash|sale|lead|when|once|after|if|until|unless|all|every|everything|nothing|none|no|not|nope|only|just|both|neither|same|existing|already|have|has|got|need|missing|yet|later|first|new|old|big|small|quiet|calm|simple|white|black|blue|red|green|yellow|minute|second|week|month|day|round|revision|version",
  "one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|half|twice|once|dozen|hundred",
  "sab|sabhi|kuch|nahi|nahin|hai|hain|dunga|dungi|denge|dega|degi|karunga|karungi|karenge|karega|bhej\\p{L}*|mera|meri|mere|hamara|hamari|main|hum|chahiye|bas|sirf",
].join("|").split("|");
/** "App" would let "apple" in, so a stem of up to three letters only counts as a whole word. */
const WHOLE = STEMS.filter((s) => s.length <= 3);
const OPEN = STEMS.filter((s) => s.length > 3);
const PROJECT_WORD = new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:${WHOLE.join("|")})(?:s|es|ed|ing)?|(?:${OPEN.join("|")})\\p{L}*)(?![\\p{L}\\p{N}])`, "iu");
const NAME = /(?<![\p{L}\p{N}])\p{Lu}[\p{L}'\u2019]+/u;
const OTHER_SCRIPT = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
const SHORT = 3;

/** One to three words of which none belongs to a project. `names` lets a name stand on its own: "Asha". */
export function saysTooLittle(text: string, names: boolean): boolean {
  if (OTHER_SCRIPT.test(text) || /\p{N}/u.test(text)) return false;
  const words = text.match(/[\p{L}\p{N}'\u2019-]+/gu) ?? [];
  return words.length <= SHORT && !PROJECT_WORD.test(text) && !(names && NAME.test(text));
}
