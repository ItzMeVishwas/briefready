import type { DimensionId } from "../dimensions";
import type { Span } from "../schema";
import { dateKey, findReplacedDates, type ReplacedDate } from "./dates";
import { isAboutAnother, isPastPrice, isReplaced, isTakenCareOf } from "./elsewhere";
import { findLacks, type Lack } from "./lacking";
import { normal } from "./normalize";
import { isSentenceBoundary, nearEnd, nearStart } from "./sentences";

/** Why words the client really wrote still do not count as a request. */
export type Doubt = "undecided" | "mentioned" | "lacking" | "elsewhere" | "replaced";

const OPENS =
  "maybe|perhaps|possibly|shayad|might (?:want|need|add|like|have)|(?:think|thinking|talk|talking|chat) (?:about|of)|discuss|(?:opinion|advice|thoughts) (?:on|about)|considering|unsure (?:about|of|if|whether)|" +
  "ideally|preferably|undecided (?:on|about|if|whether)|(?:haven'?t|have not|hasn'?t|has not|yet to) decided? (?:on|about|if|whether)|" +
  "(?:do|would|will) (?:we|i) (?:really |even |actually )?(?:need|want)|should (?:we|i) (?:have|add|include|get|do|build|make)|" +
  "on the fence (?:about|on|over)|jury (?:is|'s) (?:still )?out on|(?:in|of) two minds (?:about|on|over)|tempted (?:by|to)|toying with|(?:we|i|they)(?:'ll| will) (?:decide|think) (?:on|about)|" +
  "(?:decid|choos)(?:e|ing) between|torn between|either(?! (?:way|branch|side|end|location|shop|store|office|site|clinic|day|party|time|place|case)(?![\\p{L}]))|too (?:early|soon) (?:for|to)|park(?= (?:the|that|this|our|any) )|quoted (?:us|me)|" +
  "let (?:me|us) (?:check|ask|think|confirm|see)|check with|need to (?:check|ask|decide|think|confirm)|get back to (?:you|u) (?:on|about)|" +
  "phase (?:two|three|2|3)(?: we(?:'ll| will)?)?|back and forth (?:on|about|over)(?: is| are)?|" +
  "(?:(?:we|i)(?:'d|'ll| would| will)|might|may|could) (?:then |also |probably |maybe |perhaps )?(?:look at|consider|explore|revisit|think about)";
/** Words that start a new thought, so the doubt no longer covers what follows. */
const NEW_THOUGHT = "but|we|i|you|it|they|is|are|please|then|so|also|definitely";
const after = (opens: string, stops: string) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${opens})\\s+(?:(?!(?:${stops})(?![\\p{L}]))[\\p{L}\\p{N}'-]+[\\s,/]+){0,6}[$\\u20ac\\u00a3\\u20b9]?$`, "u");

/** "Maybe a gallery or a blog": the doubt covers a short run of words after it. */
const BEFORE = after(OPENS, NEW_THOUGHT);
/** "If the budget allows, add a live chat". A rule for visitors, as in "if a visitor clicks", is not a doubt. */
const CONDITION = /(?:^|[,;(])\s*(?:and |but )?if (?:we|you|i|there|it|time|possible|budget|the (?:budget|price|cost|money|time|timeline))(?![\p{L}])[^,;]{0,40}(?:,|\bthen\b)[^,;]{0,40}$/u;
/** "A blog, maybe", "the blog can wait", "a forum for later". */
const AFTER =
  /^\s*,?\s*(?:(?:maybe|perhaps|possibly)\s*$|(?:maybe|perhaps|possibly|probably) (?:next (?:year|month|quarter|time|season|spring|summer|autumn|winter)|later|one day|some ?day|after|in (?:the future|a few|some)|down the|at some)\b|only if\b|(?:would|'d) be (?:great|good|lovely|nice|cool|perfect) if (?:it|that|this|they|there)(?:'s|'re| is| are) (?:included|possible|cheap|affordable|free|room|time|budget|money|enough|not|no extra|within|in the (?:price|budget|package))\b|at some point|some ?day\b|baad (?:mein|me|mai)\b|one day\b|eventually\b|down the (?:line|road)|(?:until|till) later|(?:for )?later\b(?! than)|(?:can|could) wait\b|as (?:a |an )?(?:maybe|option|nice[- ]to[- ]have)|(?:is|are|would be|as) (?:a |an )?nice[- ]to[- ]have|(?:would|'d) (?:also |just |really )?be (?:nice|ideal|a (?:plus|bonus|nice touch|nice extra))\b|is optional\b|(?:would|will|is|are)(?: just| only)?(?: be)? asking for trouble\b|(?:is|are|'s|'re|stays?|was|were) (?:still |currently |now )?on (?:hold|ice|pause|the back ?burner)\b|(?:(?:is|are) )?(?:a (?:conversation|topic|question|story|project|job) )?for another (?:day|time)\b|(?:sounds?|is|looks?|seems?) (?:nice|good|great|fine|cool|lovely|fun) in (?:theory|principle)\b|if (?:there'?s|there is|we have|you have) (?:time|budget|room)|if (?:the )?(?:budget|price|cost|money|time)\b|(?:(?:which|that|it)\s+)?(?:is|are|was|were|seems?|feels?|felt) (?:way |far |a bit |just )?(?:too (?:much|expensive|pricey|costly|high)|overpriced)|(?:(?:is|are|for|in|would be|can be) )?(?:an? |the )?(?:phase (?:two|three|2|3)|(?:second|next|later) phase|version (?:two|2)|v2)\b)/u;
/** "By 3 March would be great" is a hope. "A gallery would be great" is how people ask politely. */
const HOPED_DATE = /^\s*(?:would|'d) (?:also |just |really )?be (?:great|good|perfect|lovely|awesome|amazing|best|helpful|preferred|preferable)(?![\p{L}])/u;
/** "A gallery or a map": one of the two, and the client has not said which. */
const ONE_OF_TWO_FIRST = /^\s*,?\s*or (?:an?|the) /u;
const ONE_OF_TWO_SECOND = /(?<![\p{L}])(?:an?|the) [\p{L}\p{N}-]+(?: [\p{L}\p{N}-]+)?,? or (?:an?|the) $/u;

/** A question that asks for work, as in "can you build a site with a map?", is a request like any other. */
const ASKS_FOR_WORK =
  /(?<![\p{L}])(?:(?:can|could|would|will) (?:you|u|we|i|it|this|that|the [\p{L}]+) (?:guys |please |pls |kindly |also |just )*(?:make|build|add|create|design|develop|do|include|put|set up|get|have|help|redo|redesign|fix|be|go|launch|finish|quote|deliver|automate|connect|integrate|edit|write|translate|migrate|move|update|improve|change|remove|record|draw|handle|manage|run|photograph|film|shoot|print|paint|animate|illustrate|repair|proofread|transcribe|compose|cut|clean|supply|provide|send|take|cover)|(?:can|could|would) (?:you|u) (?:please )?turn (?:it|this|that|them) (?:a)?round|you (?:could|can) (?:please )?(?:make|build|add|create|design|do|help)|looking for|(?:would|'d) (?:like|love))(?![\p{L}])|^\s*(?:please |pls |hi,? |hey,? |hello,? |also )*(?:add|build|make|create|include|design|develop|launch) /u;
/** "How much for a logo?" comes from somebody who wants a logo. "How much extra for a blog?" is still being weighed up. */
const ASKS_THE_PRICE = /(?<![\p{L}])(?:how much (?:for|(?:would|do|will) (?:you|u) (?:charge|take|want)(?: (?:me|us))? (?:for|to))|what (?:would|do|will) (?:you|u) (?:charge|take|want)(?: (?:me|us))? (?:for|to)|(?:price|quote) for)(?![\p{L}])(?!.*(?<![\p{L}])(?:extra|more|on top|additional|as well|in addition)(?![\p{L}]))/u;
const STATES_A_NEED = /(?<!(?<![\p{L}])(?:do|does|would|will|should|if|whether|what|which|why) (?:we|i|you|they|it) (?:[\p{L}]+ )?)(?<![\p{L}])(?:needs?|want)(?![\p{L}])/u;
/** "A newsletter? Honestly no." and "We need an app. I disagree." take back the sentence before them. */
const TAKEN_BACK =
  /^[\s.!?]*(?:(?:honestly|actually|well|hmm+|sorry|but|probably)[\s,]+)*(?:no|nope|nah|not (?:really|for us|now|yet|needed|sure)|(?:i|we) (?:disagree|don'?t (?:think so|agree))|(?:skip|forget|scrap|scratch|ignore) (?:it|that))(?: thanks| thank you)?\s*(?:[.!,;\n]|$)/u;

const SOMEONE_ELSE =
  "(?:previous|old|last|former|other|earlier) (?:agency|developer|designer|freelancer|company|team|guys?|vendor)|competitors?|competition|(?:we|i) (?:looked at|tried|considered|compared)|(?:we|i) (?:closed|shut|retired|abandoned|gave up)(?: down| on)?(?= (?:our|the|my) )|you (?:mentioned|suggested|proposed)|used to (?:have|sell|use|run|offer|do)";
/** More words end this one, because a request often follows: "we already have a site, add a gallery". */
const REQUEST = `${NEW_THOUGHT}|add|need|want|make|build|include`;
const MENTIONED = after(SOMEONE_ELSE, REQUEST);
const ALREADY_THERE = after("already (?:have|has|got|use|using|own)", REQUEST);
/** "We have a website. Need a logo." says what is there, and "we have a website but need it redesigned" asks for work on it. */
const HAVE_ONE = /(?<![\p{L}])(?<!(?<![\p{L}])(?:can|could|may|might|shall|should|must|would|if|until|when|once) )(?:we|i)(?:['\u2019]ve got| (?:(?:currently|do|also) )?have(?: got)?) an? (?:(?!to )[\p{L}-]+ ){0,2}$/u;
const NOTHING_ASKED = /^\s*(?:$|,? ?but (?!.*(?<![\p{L}])(?:needs?|want|please|should|must|like|fix|redo|redesign|update)(?![\p{L}])))/u;
/** "The old gallery is bad" is a remark, unless the message goes on to ask for work on it. */
const OLD_ONE = /(?<![\p{L}])(?:the|our|my) (?:old|current|existing|previous) $/u;
const REMARKED = /^ (?:is|was|looks?|feels?|has|had|does|did|came|comes)(?![\p{L}])/u;
const WORK_ON_IT = /(?<![\p{L}])(?:needs?|want|please|should|must|new|better|modern|fix|replace|improve|update|refresh|revamp|upgrade|change|move|migrate|re-?(?:do|design|build|write|make|brand|vamp)[\p{L}]*)(?![\p{L}])/u;
/** "Ideally next.js" is a wish, even when the quote starts with the word that says so. */
const WISH = /^\s*(?:ideally|preferably)(?![\p{L}])/u;
/** "Maybe 20,000" is a guess. The gate asks this only of a claim the AI calls Confirmed, since otherwise the AI has said so already. */
export const isGuess = (quote: string) => /^\s*(?:maybe|perhaps|possibly|shayad)(?![\p{L}])/iu.test(quote);
/** "Salesforce but it's too expensive": named, and turned down in the same breath. */
const TURNED_DOWN = /(?<![\p{L}])(?:is|was|it'?s|that'?s|are|were) (?:way |far |just |a bit |much )?(?:too (?:expensive|pricey|costly|much|complicated|big|slow)|overpriced)(?![\p{L}])/u;
/** "We don't have a blog yet" says what is there today. It does not ask for one. */
const NOT_THERE_YET = /(?:don'?t|do not|haven'?t|have not) (?:have|got)(?: [\p{L}-]+){0,2} $/u;
/** "Budget was $3,000 last year" is history, not this year's budget. */
const PAST_BEFORE = /(?<![\p{L}])(?:was|were|had|spent|paid)(?: [\p{L}]+){0,2} $/u;
const PAST_AFTER = /^\s*last (?:year|month|quarter|time|summer|spring|autumn|winter)(?![\p{L}])/u;
/** "We had a quote for $8,000 elsewhere" is another company's price. */
const THEIR_PRICE_QUOTED = /\d[\d,.]*k? (?:from )?(?:elsewhere|somewhere else|someone else|another (?:agency|company|developer|designer|freelancer|studio))(?![\p{L}])/u;
/** Doubt that the quote itself spells out, as in "The jury is out on multi-language support". */
const DOUBT_INSIDE = /(?<![\p{L}])(?:jury (?:is|'s) (?:still )?out on|on the fence (?:about|on|over)|(?:in|of) two minds|asking for trouble|(?:sounds?|looks?|seems?) (?:nice|good|great|fine|cool|lovely|fun) in (?:theory|principle)|for another (?:day|time)$|(?:maybe|perhaps|possibly)$)(?![\p{L}])/u;
/** "A photo gallery later" waits. "iOS first, Android later" is an order the client has settled. */
const FOR_LATER = /^(?!.*(?<![\p{L}])(?:first|now)(?![\p{L}])).*(?<!(?:or|no|not) )later$/u;
const THEIR_PRICE = /^\s*(?:from )?(?:elsewhere|somewhere else|someone else|another (?:agency|company|developer|designer|freelancer|studio))(?![\p{L}])/u;
/** "A WhatsApp button on the call, I'm still thinking." Only at the end, where nothing else is named as the thing in doubt. */
const STILL_THINKING = /(?<![\p{L}])(?:i'?m|we'?re|i am|we are) still (?:thinking|deciding|undecided|unsure|not sure)(?: (?:about|on|over) (?:it|that|this|them))?\s*$/u;
/** "A blog, but I'm not sure" and "not sure about the blog". */
const NOT_SURE_AFTER = /^[^.!?\n]{0,35}?(?<![\p{L}])(?:i'?m|we'?re|i am|we are|he'?s|she'?s|they'?re) (?:still )?not (?:so |really |entirely |quite |100% |too )?sure(?![\p{L}])/u;
const NOT_SURE_BEFORE = after("not (?:so |really |entirely |quite |100% |too )?sure (?:yet )?(?:about|of|on)", "but|please|then|so|also|definitely|is|are");
/** "I don't know if we need a blog" */
const NOT_KNOWN_BEFORE = after("(?:(?:don'?t|do not) (?:really |even |actually )?know|idk|dunno) (?:if|whether|about)", "but|please|then|so|also|definitely");
/** "My cousin made a logo, but idk if it's good enough" */
const NOT_KNOWN_AFTER = /^[^.!?\n]{0,35}?(?<![\p{L}])(?:idk|dunno|(?:don'?t|do not) (?:really |even |actually )?know) (?:if|whether) (?:it|that|this|they|those)(?:'?s|'?re)?(?![\p{L}])/u;
/** "Google Play is off the table", "a wishlist would be overkill", "the guest book idea got rejected": named first, then dismissed. */
const SOFTENED = "(?: (?:just|really|honestly|probably|totally|completely|simply|frankly|also|now|kind of|sort of|a bit))*";
const DISMISSED =
  `(?:(?:is|are|was|were|feels?|seems?|sounds?|looks?|(?:would|will|'d|'ll)${SOFTENED} (?:be|feel|seem))${SOFTENED} ` +
  "(?:pointless|unnecessary|needless|superfluous|overkill|excessive|off the (?:table|cards)|out of the question|an? (?:(?:total|complete|big|huge) )?(?:waste of (?:money|time|space|effort)|no[- ]go|non[- ]starter)|more (?:trouble|hassle|effort|work) than it'?s worth)" +
  "|(?:got|was|were|has been|have been) (?:rejected|refused|declined|turned down|voted down|(?:the |a )?thumbs down))(?![\\p{L}])";
const DISMISSED_AFTER = new RegExp(`^(?: (?:idea|plan|page|section|feature|option|suggestion|thing))? ${DISMISSED}`, "u");
const DISMISSED_INSIDE = new RegExp(`(?<![\\p{L}])${DISMISSED}`, "u");
/** "Tell us when a payment was rejected" speaks of what happens on the site. */
const HAPPENS_THERE = /(?<![\p{L}])(?:when(?:ever)?|if|once|until|after|in case|which|that|why)(?![\p{L}])/u;
/** "Comments should be switched off". Switched off at night, or on phones, is something to build. */
const OFF_FOR_GOOD = /^ (?:should|must|can|needs? to|has to|have to) (?:be|stay|remain) (?:(?:switched|turned) off|disabled)(?=\s*(?:$|[,;]| (?:please|entirely|completely|everywhere|for now|for good)(?![\p{L}])))/u;
/** "Voting module committee has rejected." */
const TURNED_DOWN_BY =
  /^ (?:(?:the|our|my) )?(?:[\p{L}]+ )?(?:committee|board|boss|team|management|owners?|clients?|partners?|husband|wife|manager|council|school|bank|family|directors?|trustees|parents|landlord|chef|venue|church|society|company|headquarters|everyone|everybody|we|they) (?:has |have |had )?(?:rejected|refused|vetoed|said no to|turned down|cancelled|voted down|ruled out)(?: it| that| this)?\s*(?:[.,;!]|$)/u;
/** "The pond is being filled in." */
const GOING_AWAY = /^ (?:is|are) being (?:filled in|removed|taken (?:out|down|away)|pulled down|torn (?:out|down)|knocked down|scrapped|retired|shut(?: down)?|dropped|closed)(?![\p{L}])/u;
/** "My son was asking for an app. I told him..." and "my partner was saying we should do a voiceover but I think...": somebody else's wish, and an answer to it. */
const SUGGESTED =
  /(?<![\p{L}])(?:was|were|keeps?|kept|has been|have been) (?:(?:asking|pushing|begging) (?:us |me )?for|(?:saying|suggesting|telling (?:me|us)) (?:that )?(?:we|i|you) (?:should|must|could|need to|have to) (?:do|have|add|get|include|make|offer|build))(?: (?:an?|the|some))? $/u;
const ANSWERED = /^[^.!?\n]{0,30}(?:(?<![\p{L}])but(?![\p{L}])|[.!;,]\s+(?:but |and )?(?:i|we) (?:told|said|think|don'?t|do not|disagree)(?![\p{L}])|[.!;,]\s+(?:no|not)(?![\p{L}]))/u;
/** "I was going to ask for video clips too, but..." */
const ONCE_PLANNED = /(?<![\p{L}])(?:was|were) (?:going|planning|hoping) to (?:ask (?:you )?for|add|have|include|get|do|suggest)(?: (?:an?|the|some))? $/u;
/** "I wouldn't say no to a matching jar label": welcome, but not asked for. */
const NOT_SAY_NO = /(?<![\p{L}])(?:wouldn'?t|would not|won'?t|couldn'?t) say no to (?:[\p{L}'-]+ ){0,3}$/u;
const LEFT_ALONE = /^\s*(?:just )?(?:as (?:it|they) (?:is|are)|as[- ]is)(?![\p{L}])/u;

/**
 * Whether the client is still weighing this up, or only mentions it. Neither is a request, so neither can be Confirmed.
 * What the client already has counts as content they can supply, but not as something to build.
 */
export function findDoubt(
  text: string,
  [start, last]: Span,
  dimension?: DimensionId,
  lacks: Lack[] = findLacks(text),
  replaced: ReplacedDate[] = findReplacedDates(text),
): Doubt | null {
  // "A blog?" asks as much with its question mark as without.
  const end = last - (text.slice(start, last).match(/\s*\?[\s?!]*$/)?.[0].length ?? 0);
  // "I don't have a logo": as material, somebody has to supply it. As work, nobody has asked for it yet.
  if (lacks.some(({ things }) => things.some(([s, e]) => start < e && end > s))) return dimension === "content" ? "lacking" : "mentioned";
  const from = nearStart(text, start);
  const to = nearEnd(text, end);
  const before = normal(text.slice(from, start));
  const rest = normal(text.slice(end, to));
  if (BEFORE.test(before) || CONDITION.test(before) || AFTER.test(rest) || WISH.test(normal(text.slice(start, end)))) return "undecided";
  if (NOT_SAY_NO.test(before)) return "undecided";
  if ((dimension === "timeline" || dateKey(text.slice(start, end))) && HOPED_DATE.test(rest)) return "undecided";
  if (STILL_THINKING.test(rest) || NOT_SURE_AFTER.test(rest) || NOT_SURE_BEFORE.test(before) || NOT_KNOWN_BEFORE.test(before) || NOT_KNOWN_AFTER.test(rest)) return "undecided";
  const quoted = normal(text.slice(start, end));
  if (DOUBT_INSIDE.test(quoted) || FOR_LATER.test(quoted)) return "undecided";
  if (SUGGESTED.test(before) && ANSWERED.test(normal(text.slice(end, end + 90)))) return "undecided";
  if (THEIR_PRICE.test(rest) || THEIR_PRICE_QUOTED.test(quoted) || isPastPrice(before, rest) || isReplaced(before, rest)) return "mentioned";
  if (dimension === "timeline" && replaced.some(({ old, now }) => start < old[1] && end > old[0] && !(start < now[1] && end > now[0]))) return "replaced";
  if (dimension !== "timeline" && dimension !== "responsibilities" && isAboutAnother(text.slice(from, to))) return "mentioned";
  if (PAST_BEFORE.test(before) && PAST_AFTER.test(rest)) return "mentioned";
  if (ONE_OF_TWO_FIRST.test(rest) || ONE_OF_TWO_SECOND.test(before)) return "undecided";
  if (text[to] === "?") {
    const question = normal(text.slice(from, to));
    if (!ASKS_FOR_WORK.test(question) && !ASKS_THE_PRICE.test(question) && !STATES_A_NEED.test(question)) return "undecided";
  }
  if (OFF_FOR_GOOD.test(rest) || (!HAPPENS_THERE.test(before) && (DISMISSED_AFTER.test(rest) || DISMISSED_INSIDE.test(quoted) || TURNED_DOWN_BY.test(rest) || GOING_AWAY.test(rest)))) return "mentioned";
  if (ONCE_PLANNED.test(before) && / but /u.test(rest)) return "mentioned";
  if ((to === text.length || isSentenceBoundary(text, to)) && TAKEN_BACK.test(normal(text.slice(to, to + 80)))) return "undecided";
  if (MENTIONED.test(before) || TURNED_DOWN.test(normal(text.slice(start, end))) || LEFT_ALONE.test(rest) || (/^ yet(?![\p{L}])/u.test(rest) && NOT_THERE_YET.test(before))) return "mentioned";
  const toBuild = dimension === "features" || dimension === "deliverables";
  if (toBuild && !HAPPENS_THERE.test(before) && isTakenCareOf(before, quoted, rest)) return "elsewhere";
  return toBuild && (ALREADY_THERE.test(before) || (OLD_ONE.test(before) && REMARKED.test(rest) && !WORK_ON_IT.test(normal(text.slice(from)))) || (HAVE_ONE.test(before) && NOTHING_ASKED.test(rest))) ? "mentioned" : null;
}
