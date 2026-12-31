import type { Span } from "../schema";
import { findLacks } from "./lacking";
import { matchSpans, normal, normalizeText } from "./normalize";
import { nearEnd, nearStart, wordsBefore } from "./sentences";

export const NEGATION_WINDOW = 35;

/** "It doesn't need to be pretty" lowers a standard. "It doesn't need to be included" leaves something out. */
const NEED_TO_BE = " (?:need|have) to be(?! (?:there|includ|in |on |part|live|added|built|made|done))";
/** "We can't move it" and "we can't log in anymore" describe where the client is stuck, not something they refuse. */
const STUCK = " (?:(?:move|change|switch|touch|replace|migrate) (?:it|them|that|this|host|provider|the (?:host|provider|domain))|log[ -]?in|sign in|get in|access|reach|remember|find(?! (?:the |any |a |enough )?(?:budget|money|time|room|space|reason|use|need|point|value))|read|work out)(?![\\p{L}])";

/** "It isn't a big job" is about size. */
const BIG_JOB = " an? (?:big|huge|large|major|complicated|complex|hard|difficult) (?:job|project|deal|thing|task|ask)";

/** "Remove ums and background noise" is the job itself. Nobody asks for noise, so nothing is being ruled out. */
const CLEANS_UP =
  " (?:(?:the|any|all|all the|my|our|those|these|some) )?(?:ums?|uhs?|filler|(?:background|wind|mic) noises?|noises?|hiss|silences?|pauses|breaths?|stutters?|watermarks?|backgrounds?|dust|scratches|stains|blemish(?:es)?|wrinkles|red[- ]eye|glare|typos?|errors?|bugs?|duplicates?|spam|malware|virus(?:es)?)(?![\\p{L}])";

/** "The contact form doesn't send" is a fault to repair. "The blog doesn't work for us" is a refusal. */
const FAULT = " (?:(?:even|really|always|properly|seem to|actually) )?(?:work|load|send|open|show|display|update|save|play|submit|respond|sync|print|fit|scroll|scale|arrive|appear|connect|fire)(?![\\p{L}])(?! (?:for|with) (?:us|me|our|my))";

/** "Moving from Wix", "migrate everything over from Wix". */
const MOVES = "(?:(?:mov|migrat)(?:e|ed|ing)|switch(?:ed|ing)?)(?: (?:away|over|everything|it|all|(?:our|the|my) (?:site|website|store|shop|blog|data)))?";

/** "We can't afford much" and "we can't afford to wait" speak of money and time. "We can't afford more work" turns something down. */
const TIGHT = " afford (?:(?:much|more|a lot)(?=\\s*(?:[.,;!?\\n]|$)| (?:than|right|now|at|this|but|and|so)(?![\\p{L}]))|to (?:wait|miss|lose|be|delay|go|spend|pay)(?![\\p{L}]))";

/** What "mat" stands before: "blog mat dalna", "chat mat lagana". */
const DO_IT = "(?:karna|karo|dalna|daalna|dalo|daalo|rakhna|banana|lagana|dena)";

/** "We can't live without the booking part" asks for it twice over. */
const CAN_NOT = "(?:can'?t|cannot|can not|couldn'?t)";

/** "His no is 98450 11223", "no: +91 98450 11223": short for number. */
const A_NUMBER = "(?:\\s?[:-]| is)? ?(?:\\[phone|\\+?\\d(?:[ -]?\\d){6,})";
const WHOSE_NUMBER = "gst|pan|vat|phone|mobile|contact|whatsapp|order|invoice|account|serial|roll|reg|registration|house|flat|id|tel|cell";
/** "His no. 98450 11223". Without the number behind it, "for my office no login" is a refusal. */
const THEIR_NUMBER = `(?!(?<=(?<![\\p{L}])(?:his|her|my|our|their|your|office|home) no)\\.${A_NUMBER})`;

/** Longer cues first. Lookaheads skip idioms that are not exclusions ("no later than", "don't forget", "no rush"). */
const CUES = new RegExp(
  "(?<![\\p{L}\\p{N}])(?:" +
    [
      `(?:don'?t|do not)(?! forget| rush| know(?![\\p{L}])| mind(?![\\p{L}])| have (?:[\\p{L}-]+ ){1,3}yet|${NEED_TO_BE})`,
      `(?:doesn'?t|does not)(?!${NEED_TO_BE}|${FAULT})`, "won'?t", "will not",
      "(?:ha(?:ve|s)n'?t|ha(?:ve|s) not) got(?! (?:(?:[\\p{L}-]+ ){1,3}yet|(?:much |any |a lot of |enough )?(?:time|money))(?![\\p{L}]))",
      `(?<!(?:wouldn'?t|would not|won'?t|couldn'?t) say )(?<!(?<![\\p{L}])(?:${WHOSE_NUMBER}) )no(?!${A_NUMBER})${THEIR_NUMBER}(?! (?:later|more|less|fewer|longer) than| problem|-code| (?:need to )?rush| hurry)`,
      `not(?! (?:say no to|(?:so |really |entirely |quite |100% |too )?sure(?! (?:if|whether|that)(?![\\p{L}]))|forget|only|just|later than|more than|less than|urgent|in a (?:rush|hurry)|too [\\p{L}])|${BIG_JOB})`,
      `(?:should|would|could|must|need|is|are|was|were|did)n'?t(?! say no to| (?:\\w+ )?more than|${BIG_JOB})`,
      `(?:can'?t|cannot)(?! (?:live|do|manage|cope|work|open|run|launch|function|survive) without| (?:wait|spend|pay|go)(?![\\p{L}])|${TIGHT}| (?:\\w+ )?more than|${STUCK})`, "can go(?= (?:too|as well)(?![\\p{L}])|\\s*(?:[.,;!?]|$))",
      `(?:remov(?:e|es|ed|ing)|get(?:ting)? rid of|tak(?:e|en|ing) (?:out|off|down))(?!${CLEANS_UP})`, "scrap(?:ped)?", "ditch(?:ed|ing)?", "omit(?:ted)?",
      "drop(?:ped)?(?!-offs?(?![\\p{L}]))(?!(?: (?:it|them|this|that|these|those|everything))? offs?(?![\\p{L}]))(?![- ]?(?:down|us|me|in|by|ship)(?![\\p{L}]))",
      "(?<!(?:don'?t|do not|never|not) )forget(?: about)?", "delet(?:e|ing)", "kill(?: off)?", "bin(?= (?:the|that|our))",
      "cut(?:ting)?(?= (?:out|the|our|that)(?! (?:price|cost|budget|time|fee)))",
      "talked (?:us|me|him|her|them) out of", "(?<!from )scratch(?= (?:the|that|our|any)(?![\\p{L}]))", "(?:got|was|were|been) (?:vetoed|shot down|axed|binned|canned)", "ignore (?:him|her|them)", "(?<=: )pass(?=\\s*(?:[.!;,]|$))",
      "hold(?:ing)? off", "hardly", "hate[sd]?", "stop(?:ping)? (?:using|doing|running|sending)", "(?<=(?:we|i|they|have|'ve|you) )stopped (?:using|doing|running|sending)",
      "(?<!(?:test(?:ed|ing)?|check(?:ed|ing)?|measur(?:ed?|ing)|audit(?:ed|ing)?|compar(?:ed?|ing)|match(?:ed|ing)?|review(?:ed|ing)?)(?: [\\p{L}\\p{N}'-]+){0,4} )against(?! (?:the clock|time))", "(?<!(?:(?:or|else|otherwise|before|if) (?:we|i|they)|will|'ll|might) )lose(?= (?:the|that|our))", "nobody", "rul(?:e|ed|ing) (?:it )?out", "steer(?:ed|ing)? clear of", "stay(?:ing)? away from", `(?<!${CAN_NOT} )do without`, "(?<!(?:admins?|moderators?|mods?) )(?:bans|forbids|prohibits)", "nothing (?:[\\p{L}-]+ )?like",
      // "Nothing cartoonish" rules out a look. "Nothing fancy" is about size, and "nothing really" is about nothing.
      "nothing(?= (?!fancy|really|only|many|any|every)(?:[\\p{L}-]{3,}(?:ish|[^l]y|sy|ly-looking|[iu]c|al|ful)|corporate|dark|loud|pink|cute|childlike|generic|salesy)(?![\\p{L}]))",
      "(?:keep|kept|leav(?:e|ing)|left) (?:[\\p{L}-]+ ){1,4}(?:out|off|away)", "(?:want|like) (?:[\\p{L}-]+ ){1,4}gone",
      `(?<!${CAN_NOT} (?:live|do|manage|cope|work|open|run|launch|function|survive) )without(?! (?:fail|delay|doubt|question)(?![\\p{L}]))`, "skip(?:ping)?", "exclud(?:e|es|ed|ing)", "avoid(?:ing)?",
      "never(?! (?:had|been|done|used|tried|owned|made|built|run|hired|ordered)(?![\\p{L}])[^.!?\\n]{0,60}(?<![\\p{L}])before(?![\\p{L}]))", "except", "zero (?:interest|need|use|plans?|desire)", "(?<!(?<![\\p{L}])(?:kids|children|we|they|people|staff|students|pupils|guests|tenants|parents|customers|everyone|everybody) )(?:is|are) out(?! (?:of|on|in|now|there|here|soon|today))",
      `${MOVES} from(?! (?:the )?\\d)`, "minus(?! \\d)", "out of scope", "exclusions?(?=\\s*:)", "leave out", "instead of",
      // Romanised Hindi, as in "online payment nahi chahiye", "blog mat daalna" and "blog ke bina".
      "nah?[ie]e?n?(?= )", "nahi", "nahin", "nhi", `mat(?= ${DO_IT}(?![\\p{L}]))`, "(?<=k[ei] )bina", "chh?od(?:d?o| do| dena| dijiye)", "rehne (?:do|dein|dijiye)", "hata(?:o| do| dena| dijiye)", "rather than", "neither", "nor",
    ].join("|") +
    ")(?![\\p{L}\\p{N}])",
  "u",
);

const BULLET_MARK = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;
const BULLET = new RegExp(`${BULLET_MARK.source}\\S`);

/** What may follow a cue before its list starts: "don't include a blog, ...", "we don't want a blog, ...". */
const OPENING_VERB = /^\s*(?:(?:sure|if|whether|that|we|i|need|offer|sell|want|require|include|add|make|build|have|use|put|do|be|to|really|even|any)\b\s*)+/;
const JOINS = /[,/&]|\b(?:and|or|nor)\b/;
/** Words that start a new thought, so the list of things to leave out is over. */
const NEW_THOUGHT =
  /\b(?:but|we|i|you|it|they|needs?|wants?|please|pls|just|only|instead|then|so|also|include|add|make|build|give|show|use|keep|launch|is|are|should|will|would|must|can|worry|mind|rush|hurry|problem|issue)\b/;

const THING =
  "(?:websites?|sites?|apps?|blogs?|shops?|stores?|pages?|forms?|newsletters?|galler(?:y|ies)|forums?|chat|log-?in|payments?|gateway|logos?|maps?|dashboard|calendar|buttons?|system|checkout|booking|videos?|photos?|testimonials|reviews|descriptions?|hosting|domain|captions|subtitles|translations?)";
/** Words that may stand between the entries of a plain list. Anything else could change what the sentence means. */
const LISTED = `(?:\\s|,|&|(?:and|with|an?|some|new|online|contact|booking|photo|mobile|live|landing|search|simple|${THING})(?![\\p{L}]))*`;
/**
 * "A gallery and a map, but no blog": the cue follows "but" and names its own thing, and nothing except a list stands
 * between it and the quote. "A shop would be great but we can't" does not qualify. After a mere comma the guard also
 * stays cautious and asks, because "a gallery, no blog" is too easily misread.
 */
const LIST_THEN_BUT = new RegExp(`^${LISTED}(?:but\\s+)?$`, "u");
const OWN_OBJECT = new RegExp(
  `^\\s+(?:an?\\s+|any\\s+)?(?:(?!(?:the|our|my|your|usual|same|for|on|in|at|to|of|priority)(?![\\p{L}]))[\\p{L}-]+\\s+)?${THING}(?![\\p{L}])`,
  "u",
);
/** "No blog, but please add a contact form": the client has turned to what they do want, and names it at once. */
const BUT_WANTED = new RegExp(`\\bbut\\s+(?:(?:please|we|i|do|would|definitely|really|also|still)\\s+)*(?:add|include|need|want|like)\\b${LISTED}$`, "u");

/** What a list of tasks starts its entries with. */
const COMMAND = "(?:add|build|make|create|include|put|set up|fix|repair|update|change|replace|swap|improve|speed up|redo|redesign|integrate|connect|move|rename|translate|launch|write)";
/** "Remove the blog, add a careers page": the client has gone on to the next task on the list. */
const NEXT_TASK = new RegExp(`(?:[,;]\\s*(?:(?:and|then|but|also|please|pls|instead|just)\\s+)*|\\s(?:and|then)\\s+(?:(?:then|also|please|pls)\\s+)*)${COMMAND}(?![\\p{L}])`, "u");
/** "Don't add a blog, build a forum or create a shop": the "or" ties all of it to the "don't". */
const OR_COMMAND = new RegExp(`(?<![\\p{L}])(?:or|nor) ${COMMAND}(?![\\p{L}])`, "u");
const COMMANDS = new RegExp(`(?<![\\p{L}])${COMMAND}(?![\\p{L}])`, "gu");
/** "Order without calling us" says how. "Something we can live without for now" rules out what came before it. */
const LIVE_WITHOUT = /(?<![\p{L}])(?:live|manage|do|be|go|get by|cope|survive|start|launch) $/u;

const WHOLE_CLAUSE = /^(?:i|we|you|he|she|they)(?:'ll| will) (?!not\b|never\b)/;
/** "To our bank account, not through a third party" is about how, not about whether. "6 pages instead of 8" wants the 6. */
const OTHER_WAY = /^(?:not (?:through|via)|instead of|rather than) /i;
/** "COD option, size chart not required": the refusal has its own subject, after the comma. */
const OWN_SUBJECT = /[,;]\s*(?!(?:but|and|or|which|that|it|this|these|those|they|we|i|is|are|was|were|please|pls|maybe|still|really|just|also|probably|definitely|so|if|for|at|in|on|with|any|none|both|all)\b)[\p{L}-]+(?: [\p{L}-]+){0,2} (?:(?:is|are) )?$/iu;
const NOT_NEEDED = /^not (?:required|needed|necessary|wanted|important)\b/i;
/** "Dark theme, no stock photos": a look cannot be left out the way a page can, so "no" cannot mean it. */
const NO_THING = /^(?:no|without) (?!(?:thanks?|need|way|longer|more|really|please|not|if|for|now|problem)\b)[\p{L}]/iu;
/** "Calm and natural, not clinical" */
const NOT_THAT_LOOK = /^not (?!(?:needed|required|necessary|wanted|now|yet|sure|really|important|ideal|allowed|possible|included|interested|today|ever|anymore)\b)[\p{L}-]+\s*(?:[.,;!?\n]|$)/iu;
const NAMES_A_THING = new RegExp(`(?<![\\p{L}])${THING}(?![\\p{L}])`, "iu");
/** Hindi puts "nahi" after the thing it refuses, and "chahiye" closes the thought before it. */
const HINDI = /^(?:nah|nai|nhi|mat$|bina|chh?od|rehne|hata)/;
const CLOSES_A_WISH = /;|(?<![\p{L}])(?:cha+h?i+y?e+n?|hain?|bana(?:o|na|ni)|lagao|karo|hoga|hona|dunga|dungi|denge|lekin)(?![\p{L}])/iu;
/** "Mujhe nahi chahiye blog" turns that order round: its own clause names nothing before the "nahi", and something after it. */
const NAMES_NOTHING = /(?:^|[.!?,;\n])\s*(?:(?:mujhe|muje|mujhko|hume|hamein|humein|hamko|humko|abhi|filhal|bhai|bhaiya|sir|please|pls|toh?|bilkul)\s+)*$/i;
const NAMES_IT_NEXT = new RegExp(`^\\s+(?:cha+h?i+y?e+n?|${DO_IT})\\s+(?!(?:hai|hain|ab|abhi|aur|please|pls|bhai|sir)(?![\\p{L}]))[\\p{L}\\p{N}]`, "iu");
/**
 * "Hand over to a person when it doesn't know", "text the parents if the child is not at school": the "not" says when.
 * Only plain states count, and never the client's own people: "if our boss doesn't need it" is a doubt about the thing itself.
 */
const SAYS_WHEN = /(?<![\p{L}])(?:when(?:ever)?|once|until|in case|if|unless)\s+(?!(?:we|i|you|u|my|our|that|this)(?![\p{L}]))(?:[\p{L}'\u2019-]+\s+){0,4}$/iu;
const STATE =
  /^\s+(?:[\p{L}]+\s+){0,2}?(?:knows?|understands?|answers?|reply|replies|responds?|paid|pays?(?! for)|valid|available|present|at (?:school|home|work)|in (?:our|the|your|their) (?:area|range|zone|list)|logged in|signed in|registered|online(?!\s+[\p{L}])|internet|connection|signal|wi-?fi|in stock|stock|found|confirmed|arrived?|delivered|turn(?:ed)? up|show(?:ed)? up)(?![\p{L}])/iu;
/** "Order cakes online, but we can't deliver outside Leeds": the "but" starts a sentence of its own, with its own subject. */
const BUT_THEY = /(?:,|\s)\s*but\s+(?:we|i|they|he|she|(?:our|my|the) [\p{L}]+)\s+$/iu;
/** What such a sentence is about: another thing, or how far they deliver. "But we don't want more work" and "but we don't need new pages" are reasons against the first half. */
const ITS_OWN_MATTER = new RegExp(`^\\s+(?:(?:take |(?:want|need|include|have|offer) (?!(?:any |an? )?(?:(?:new|more|extra|other|additional|further|another|separate) |(?:[\\p{L}-]+ (?:and|or) )?pages?(?![\\p{L}]))))(?:any |an? )?(?:[\\p{L}-]+ ){0,2}?${THING}|(?:deliver|ship|post|travel) [\\p{L}]+)(?![\\p{L}])`, "iu");
/** "But we can't afford it", "but we don't have time" and "but we don't use the page" do speak of what came before. */
const SPEAKS_OF_IT =
  /(?<![\p{L}])(?:it|that|this|the|them|these|those|ones?|either|any ?more|yet|afford|justify|think|see|sure|costs?|expensive|budget|money|time)(?![\p{L}])/iu;
/** "From Wix to WordPress" leaves Wix behind, and nothing else. The words before "to" are what is left. */
const ONWARD = /^(\s+[^.!?,;\n]{1,40}?)\s+(?:over )?(?:to|onto|into)\s+[\p{L}]/iu;
/** "There's no wiggle room", "it can't be later than 3 July", "not a rupee more": the words hold a figure or a date in place. */
const FIRM =
  /^(?:no (?:wiggle|flexib|negotia|extension|exception|excuses|room|more(?=\s*(?:[.,;!?\n]|$))|(?:penny|rupee|cent|dollar|pound) more)|not (?:(?:a|one) (?:single )?(?:penny|rupee|cent|dollar|pound|paisa|day|minute|hour)|negotiable|flexible|any (?:more|later))|(?:can'?t|cannot|won'?t|don'?t|do not|must not|mustn'?t|shouldn'?t|should not|couldn'?t)(?: (?:really|possibly|want to|afford to))? (?:be (?:any )?(?:later|more than|moved|after|over|late)|go (?:over|above|beyond|past|higher)|move|shift|push|extend|stretch|exceed|slip|miss)(?![\p{L}]))/iu;
/** "There's no contact form right now and we need one." */
const WANTS_ONE = /(?:,|(?<![\p{L}])(?:and|but|so))\s+(?:(?:we|i) (?:(?:really|do|definitely|now) )*(?:need|want|require|would like)|(?:we|i)['\u2019]d like|please add|that needs to change)(?: (?:one|it|that|them|some))?\s*(?:[.,;!?\n]|$)/iu;
const NONE_HERE = /(?<![\p{L}])(?:there(?:['\u2019]s| is| are)|(?:we|i|it) (?:(?:currently|still) )?ha(?:ve|s))\s+$/iu;
/** "It has to work on phones because most of our folks don't own a computer": the reason for a wish. */
const REASON = /(?<![\p{L}])(?:because|since|as)\s+(?!(?:we|i|you|the client|(?:my|our) (?:boss|partner|client|manager))(?![\p{L}]))[^.!?;,\n]*$/iu;
const THEY_LACK = /^\s+(?:own|have|know|read|speak|understand|carry)(?![\p{L}])/iu;
const STATES_A_WISH = /(?<![\p{L}])(?:has to|have to|must|should|needs?|want|please|add)(?![\p{L}])/iu;
/** "Our farmers won't use all that and login should be by phone number": what comes after the "and" is a sentence of its own. */
const TURNS_TO_A_WISH = /(?<![\p{L}])(?:it|that|this|them|those|these) (?:and|but|so),? (?:(?:the|our) )?$/iu;
const SAYS_HOW = /(?<![\p{L}])(?:should|must|has to|have to|needs? to) (?!not(?![\p{L}]))[\p{L}]/iu;
/** "Real-time isn't essential, refreshed hourly will do" */
const WILL_DO = /^[^.,;!?\n]{0,40}(?<![\p{L}])(?:will do|would do|(?:is|are|would be) (?:fine|enough|ok|okay|good enough)|works for us)(?![\p{L}])/iu;
/** "The board hated both", "I've talked her out of it": what is refused was named before, and all of it is meant. */
const ALL_OF_IT = /^ (?:both|all(?: of (?:it|them|that|those))?|them|it|those|the lot|everything)(?![\p{L}])/iu;
const LIST_GOES_ON = /^\s*(?:,|&|\+|(?:and|or|plus)(?![\p{L}]))(?!.*(?<![\p{L}])(?:but|however|please|pls|need|add|keep|old|current|existing|remove)(?![\p{L}]))[^.!?;\n]{0,120}$/iu;
/** "Actually scrap the countdown bit": the thing is named again, and shorter. */
const TAKEN_BACK = /(?<![\p{L}])(?:scrap|skip|drop|forget(?: about)?|remove|ditch|lose|cut|leave out|cancel|no need for|(?:don['\u2019]?t|do not) need) (?:(?:the|that|our|this) )?([\p{L}-]+(?: [\p{L}-]+)?) (?:bit|part|thing|idea|stuff|section|piece|feature|request)(?![\p{L}])/giu;
const COMPARES = /^not like (?:those|these|the|other|some|your)\b/i;

export interface NegationTrigger {
  /** The wording that set off the guard, as offsets into the message. */
  cue: Span;
  /** Characters between the cue and the quote. 0 when the quote contains it. */
  distance: number;
  where: "before" | "after" | "inside";
}

export interface NegationGuard {
  isNegated(span: Span): boolean;
  /** The nearest wording that rules this text out, or null when nothing does. */
  trigger(span: Span): NegationTrigger | null;
  /** Every line the client listed under a heading such as "What we don't need:", without its bullet. */
  leftOut: Span[];
}

/** Asks once about each cue. */
function once(ask: (cue: Span) => boolean): (cue: Span) => boolean {
  const known = new Map<number, boolean>();
  return (cue) => {
    if (!known.has(cue[0])) known.set(cue[0], ask(cue));
    return known.get(cue[0])!;
  };
}

export function createNegationGuard(text: string, reach = NEGATION_WINDOW): NegationGuard {
  const lacks = findLacks(text);
  const cues = matchSpans(normalizeText(text), CUES);
  const cuesIn = (from: number, to: number) => cues.filter(([s, e]) => s < to && e > from);
  const excludedLists = findExcludedLists(text, cuesIn);

  /** "We have a logo but no photos" turns down neither of them. What follows the photos is still guarded. */
  const isLack = (cue: Span, [start, end]: Span) =>
    lacks.some((lack) => lack.whole[0] < cue[1] && lack.whole[1] > cue[0] && (end <= lack.cue[0] || lack.things.some(([s, e]) => start < e && end > s)));

  /** "Moving from Wix to WordPress, keep the old links": only Wix is left behind. */
  const isOnward = ([cueStart, cueEnd]: Span, [start]: Span) => {
    const left = /^(?:mov|switch|migrat)/i.test(text.slice(cueStart, cueEnd)) ? text.slice(cueEnd).match(ONWARD)?.[1].length : undefined;
    return left !== undefined && (start < cueEnd || start >= cueEnd + left);
  };

  const isCondition = ([cueStart, cueEnd]: Span, [, end]: Span) => {
    if (cueStart < end) return false;
    const gap = text.slice(end, cueStart);
    return !/[.!?;\n]/.test(gap) && SAYS_WHEN.test(gap) && STATE.test(text.slice(cueEnd, nearEnd(text, cueEnd)));
  };

  const isAside = ([cueStart, cueEnd]: Span, [start, end]: Span) => {
    if (cueStart < end) return false;
    const gap = text.slice(end, cueStart);
    const rest = text.slice(cueEnd, nearEnd(text, cueEnd));
    const repeats = () => (text.slice(start, end).match(/[\p{L}]{4,}/gu) ?? []).some((word) => rest.toLowerCase().includes(word.toLowerCase()));
    return BUT_THEY.test(gap) && ITS_OWN_MATTER.test(rest) && !SPEAKS_OF_IT.test(rest) && !repeats();
  };

  const isFirm = ([cueStart]: Span, [start, end]: Span) => /\d/.test(text.slice(start, end)) && FIRM.test(text.slice(cueStart));

  const isWantedAfterAll = ([cueStart, cueEnd]: Span, [start, end]: Span) =>
    cueEnd <= start && NONE_HERE.test(wordsBefore(text, cueStart)) && WANTS_ONE.test(text.slice(end, nearEnd(text, end) + 1));

  const isReason = ([cueStart, cueEnd]: Span, [, end]: Span) =>
    cueStart >= end && REASON.test(text.slice(end, cueStart)) && STATES_A_WISH.test(text.slice(nearStart(text, end), cueStart)) && THEY_LACK.test(text.slice(cueEnd)) && !SPEAKS_OF_IT.test(text.slice(cueEnd, nearEnd(text, cueEnd)));

  /** The quote itself says what to do, after a refusal that is complete without it. */
  const isOwnWish = ([, cueEnd]: Span, [start, end]: Span) => {
    if (cueEnd > start) return false;
    const between = text.slice(cueEnd, start);
    return (TURNS_TO_A_WISH.test(between) && (SAYS_HOW.test(text.slice(start, end)) || /^ (?:should|must|has to|have to|needs? to) (?!not(?![\p{L}]))/iu.test(text.slice(end)))) || (/[,;]\s*$/.test(between) && WILL_DO.test(text.slice(start)));
  };

  const pointsBack = ([cueStart, cueEnd]: Span, [, end]: Span) =>
    cueStart >= end && ALL_OF_IT.test(text.slice(cueEnd)) && LIST_GOES_ON.test(text.slice(end, cueStart));

  const takenBack = Array.from(text.matchAll(TAKEN_BACK), (m) => ({ cue: [m.index, m.index + m[0].length] as Span, words: normal(m[1]).split(" ") }));
  const isTakenBack = ([start, end]: Span) => {
    const words = takenBack.length > 0 ? normal(text.slice(start, end)).split(/[^\p{L}\p{N}-]+/u) : [];
    return takenBack.filter(({ cue, words: refused }) => cue[0] >= end && refused.every((word) => words.includes(word)));
  };

  const tiedByOr = (cueEnd: number, start: number) => OR_COMMAND.test(normal(text.slice(cueEnd, nearEnd(text, start))));
  /** The verb may stand before the quote or be its first word. */
  const isNextTask = (cueEnd: number, [start, end]: Span) =>
    NEXT_TASK.test(normal(text.slice(cueEnd, start + text.slice(start, end).search(/\s|$/)))) && !tiedByOr(cueEnd, start);

  const isHindi = once(([cueStart, cueEnd]: Span) => HINDI.test(normal(text.slice(cueStart, cueEnd))));
  const looksAhead = once(([cueStart, cueEnd]: Span) => NAMES_NOTHING.test(wordsBefore(text, cueStart)) && NAMES_IT_NEXT.test(text.slice(cueEnd)));

  /** Whether the quote is a later entry in the list this cue opens, however long the list is. */
  const listReaches = (cue: Span, [start, end]: Span) => {
    const cueEnd = cue[1];
    if ((isHindi(cue) && !looksAhead(cue)) || isNextTask(cueEnd, [start, end])) return false;
    const tied = tiedByOr(cueEnd, start);
    const between = normal(text.slice(cueEnd, start)).replace(tied ? COMMANDS : /^$/, "").replace(OPENING_VERB, "");
    return JOINS.test(between) && !NEW_THOUGHT.test(between);
  };

  /** Whether a nearby cue is plainly about something other than this quote. Any doubt keeps the flag. */
  const isAboutSomethingElse = ([cueStart, cueEnd]: Span, [start, end]: Span) => {
    // "Premium looking, not like those cheap ones": it describes the look, and rules out nothing that comes before it.
    if (cueStart >= start && COMPARES.test(text.slice(cueStart))) return true;
    const hindi = isHindi([cueStart, cueEnd]);
    const ahead = hindi && looksAhead([cueStart, cueEnd]);
    if (cueEnd <= start) {
      if (hindi) return !ahead;
      const between = normal(text.slice(cueEnd, start));
      if (isNextTask(cueEnd, [start, end])) return true;
      // "No admin panel for now, we'll manage in a spreadsheet": the quote is a new sentence in all but the full stop.
      return BUT_WANTED.test(between) || (/[,;]\s*$/.test(between) && WHOLE_CLAUSE.test(normal(text.slice(start, end))));
    }
    if (cueStart < end) return false;
    const rest = text.slice(cueStart);
    const gap = text.slice(end, cueStart);
    // "Blog, newsletter nahi chahiye" refuses both. A count, as in "5 page, online payment nahi chahiye", is not part of such a list.
    if (hindi) return ahead || CLOSES_A_WISH.test(gap) || (gap.includes(",") && /^\d/.test(text.slice(start)));
    if (OTHER_WAY.test(rest) || (NOT_NEEDED.test(rest) && OWN_SUBJECT.test(gap))) return true;
    if (/[,;]\s*$/.test(gap) && (NO_THING.test(rest) || NOT_THAT_LOOK.test(rest)) && !NAMES_A_THING.test(text.slice(start, end))) return true;
    const cue = normal(text.slice(cueStart, cueEnd));
    const between = normal(text.slice(end, cueStart));
    if (cue === "without" && /^\s+(?!(?:it|them|that|this|for|at|right)(?![\p{L}]))[\p{L}]/iu.test(text.slice(cueEnd)) && !LIVE_WITHOUT.test(between)) return true;
    const turns = cue === "without" || (/^(?:no|not)$/.test(cue) && /\bbut\s+$/.test(between));
    return turns && LIST_THEN_BUT.test(between) && OWN_OBJECT.test(normal(text.slice(cueEnd, nearEnd(text, cueEnd))));
  };

  const trigger = (span: Span): NegationTrigger | null => {
    const [start, end] = span;
    const first = nearStart(text, start);
    const from = Math.max(start - reach, first);
    const to = Math.min(end + reach, nearEnd(text, end));
    const place = (cue: Span): NegationTrigger => {
      if (cue[1] <= start) return { cue, distance: start - cue[1], where: "before" };
      if (cue[0] >= end) return { cue, distance: cue[0] - end, where: "after" };
      return { cue, distance: 0, where: "inside" };
    };
    const rulesOut = (cue: Span) => {
      const near = cue[0] < to && cue[1] > from && !isAboutSomethingElse(cue, span);
      const listed = !near && cue[1] <= start && cue[1] >= first && listReaches(cue, span);
      return (near || listed || (cue[1] <= nearEnd(text, end) && pointsBack(cue, span))) && ![isLack, isOnward, isCondition, isAside, isFirm, isWantedAfterAll, isReason, isOwnWish].some((excuses) => excuses(cue, span));
    };
    // The nearest one is the answer, so the rest need no look.
    const nearest = cuesIn(Math.min(from, first), Math.max(to, nearEnd(text, end))).map(place).sort((a, b) => a.distance - b.distance).find(({ cue }) => rulesOut(cue));
    const headings = excludedLists.filter(({ item: [s, e] }) => start >= s && end <= e).map(({ cue }) => place(cue));
    return [...(nearest ? [nearest] : []), ...headings, ...isTakenBack(span).map(({ cue }) => place(cue))].reduce<NegationTrigger | null>((best, next) => (best && next.distance >= best.distance ? best : next), null);
  };

  const leftOut = [...findOutOfScope(text), ...excludedLists.map(({ item: [start, end] }): Span => {
    const line = text.slice(start, end);
    return [start + line.match(BULLET_MARK)![0].length, start + line.trimEnd().length];
  })];
  return { trigger, isNegated: (span) => trigger(span) !== null, leftOut };
}

/** Words after "no" that name nothing one could build: "no rush", "no idea", "without any trouble". */
const NOTHING_TO_BUILD =
  "(?:worry|worries|problems?|ideas?|rush|hurry|thanks?|issues?|doubts?|pressure|stress|limits?|preferences?|deadlines?|budget|clue|experience|trouble|delays?|time|money|need|way|one|matter|longer|more|less|fewer|later|earlier|than|further|surprises?|hidden|extra|fuss|frills|strings|anything|something|nothing|everything|much|many|too|very|really|it|that|this|them|those|these|you|me|us|him|her|people|to|be|being|is|are|not|if|any|such|big|fancy|exceptions?|questions?|changes?|break|compromise|cost|charge|fees?|access|(?!(?:booking|landing|pricing|shipping|billing|messaging|streaming|tracking|marketing|hosting|listing|rating|training)s?(?![\\p{L}]))[\\p{L}]+ing)(?![\\p{L}])";
const REFUSES = new RegExp(
  "(?:^|[.!?;,:(]\\s*|\\n\\s*|(?<![\\p{L}])(?:and|but|so|with|also|we|i|please|pls)\\s+)" +
    "(?:no|(?:we |i )?(?:don['\u2019]?t|do not) (?:need|want|include|add)|(?:we|i)(?:['\u2019](?:re|m)| are| am) not (?:doing|offering)(?! (?:well|great|good|badly|bad|ok(?:ay)?|business|enough|so|as|our best|(?:an?|such an?) (?:great|good|bad|awful|terrible|amazing))(?![\\p{L}]))|skip|without|leave out|exclude)\\s+(?:(?:an?|any|the|our)\\s+)?" +
    `((?:(?!${NOTHING_TO_BUILD})[\\p{L}][\\p{L}-]*(?: (?!(?:for|yet|at|right|please|pls|this|either|needed|required|necessary|thanks|now|because|since|as)(?![\\p{L}]))(?=[\\p{L}]))?){1,3})` +
    "(?=\\s+(?:for now|yet|at the moment|right now|please|pls|this time|either|needed|required|necessary|thanks)(?![\\p{L}])|\\s*(?:[.,;!?\\n)]|$))",
  "giu",
);

/** "Size chart not required", as an entry of a list. */
const NOT_REQUIRED = new RegExp(
  `(?:^|[.!?;,:\\n]\\s*)((?:(?!${NOTHING_TO_BUILD}|(?:it|is|are|but|and|or|which|we|i|a|an|the)(?![\\p{L}]))[\\p{L}][\\p{L}-]* ){1,3})(?:is |are )?not (?:required|needed|necessary|wanted)(?![\\p{L}])`,
  "giu",
);

/** "Do not use the photos from our old site" and "we hate our current website" are about the old ones, so new ones can still be asked for. */
export const onlyTheOldOnes = (text: string, [start, end]: Span): boolean =>
  /\b(?:old|current|existing|previous|last) $/i.test(wordsBefore(text, start)) ||
  /^ (?:from|on|of|in) (?:(?:our|the|my|that|your) )?(?:old|current|existing|previous|last)\b/i.test(text.slice(end));

/** What the client names right before "not required". */
export const findNotRequired = (text: string): Span[] =>
  Array.from(text.matchAll(NOT_REQUIRED), (m) => wordsAt(m.index + m[0].indexOf(m[1]), m[1]));

/** What the client names right after "no", "skip" or "we don't need". */
export const findRefused = (text: string): Span[] =>
  Array.from(text.matchAll(REFUSES), (m) => wordsAt(m.index + m[0].length - m[1].length, m[1]));

/** Things the client says they do not need, or asks to leave out in so many words. That is a decision, so nobody has to ask whether it is in or out. */
export const findNotNeeded = (text: string): Span[] =>
  Array.from(text.matchAll(REFUSES)).filter((m) => /(?:(?:n['\u2019]?t|not) (?:need|want|include|add)|\b(?:skip|leave out|exclude))\s/i.test(m[0])).map((m) => wordsAt(m.index + m[0].length - m[1].length, m[1]));

/** "Pls no pink", "we would not want the video on the homepage": a plain no, right before the thing. */
const SAYS_NO_TO = /(?<![\p{L}])(?:(?:do|would)(?:n?['\u2019]?t| not) (?:really )?(?:need|want|like|include|add)|(?:please|pls|plz|kindly) (?:no|skip|avoid))(?: (?:an?|the|any|our))? $/iu;
const NOT_FOR_GOOD = /(?<![\p{L}])(?:maybe|perhaps|later|unless|if|not sure|might|yet)(?![\p{L}])/iu;
/** "No blog, shop or forum": the no is for all of them, and they are asked about together. */
const ONE_OF_SEVERAL = /^\s*(?:(?:,[^.!?;\n]{1,60})?\s(?:or|nor|and)(?![\p{L}])|[/&])/iu;
export const isPlainNo = (text: string, [start, end]: Span): boolean =>
  SAYS_NO_TO.test(wordsBefore(text, start)) && !NOT_FOR_GOOD.test(text.slice(start, nearEnd(text, end))) && !ONE_OF_SEVERAL.test(text.slice(end)) && !onlyTheOldOnes(text, [start, end]);

const CHANGING = "(?:redesign|redo|change|touch|alter|modify|replace|rework|rewrite)";
const HANDS_OFF = new RegExp(`(?<![\\p{L}])(?:do not|don['\u2019]?t|never|no need to) ${CHANGING} `, "iu");
/** "Please do not redesign it": the client keeps the thing, and wants no work on it. */
export const isLeftAlone = (text: string, [start, end]: Span): boolean =>
  // "The logo, colours and menu" are all left alone. In "the logo, the forum is not needed" the second one has a no of its own.
  (new RegExp(`${HANDS_OFF.source}(?:(?:the|our|my|this|that) )?(?:[^.!?;\\n]{1,60}(?:,| or| and| nor) )?(?:(?:the|our|my|this|that) )?(?:(?:old|current|existing|present) )?$`, "iu").test(wordsBefore(text, start)) && !/^,? (?:is |are )?(?:not|no longer) /i.test(text.slice(end))) ||
  new RegExp(`${HANDS_OFF.source}(?:it|them|that|this|those)(?![\\p{L}])`, "iu").test(text.slice(end, nearEnd(text, end)));

const LEFT_BEHIND = new RegExp(`(?<![\\p{L}])${MOVES} from (?:(?:the|our|my|an?|old) )*([\\p{L}][\\p{L}\\p{N}.-]*[\\p{L}\\p{N}])`, "giu");
/** "We are moving from Wix": the client has said goodbye to it. */
export const findLeftBehind = (text: string): Span[] =>
  Array.from(text.matchAll(LEFT_BEHIND), (m) => wordsAt(m.index + m[0].length - m[1].length, m[1]));

/** "Not in scope: mobile app, user management." names each thing once, on one line. */
const OUT_OF_SCOPE = /(?<![\p{L}])(?:not in scope|out of scope|not included|excluded|exclusions)\s*:[ \t]*(?=\S)([^\n.;!?]+)/giu;
const findOutOfScope = (text: string): Span[] =>
  Array.from(text.matchAll(OUT_OF_SCOPE)).flatMap((m) => {
    const from = m.index + m[0].length - m[1].length;
    return Array.from(m[1].matchAll(/(?:(?!\s*(?:,|&|\band\b|\bor\b)).)+/gu), (part): Span => {
      const lead = part[0].length - part[0].replace(/^(?:\s|,|&|(?:and|or|any|an?|the)\s)+/iu, "").length;
      return wordsAt(from + part.index + lead, part[0].slice(lead));
    }).filter(([s, e]) => e - s > 1);
  });

const wordsAt = (start: number, words: string): Span => [start, start + words.trimEnd().length];

/** Bullets under a heading such as "Don't include:" inherit its negation. */
function findExcludedLists(text: string, cuesIn: (from: number, to: number) => Span[]): Array<{ item: Span; cue: Span }> {
  const ranges: Array<{ item: Span; cue: Span }> = [];
  let offset = 0;
  let cue: Span | undefined;
  for (const line of text.split("\n")) {
    const end = offset + line.length;
    if (line.trim()) {
      if (BULLET.test(line)) {
        if (cue) ranges.push({ item: [offset, end], cue });
      } else {
        cue = line.trimEnd().endsWith(":") ? cuesIn(offset, end)[0] : undefined;
      }
    }
    offset = end + 1;
  }
  return ranges;
}
