import type { DimensionId } from "../dimensions";
import { matchSpans, normal, normalizeText } from "../gate/normalize";
import { createNegationGuard } from "../gate/negation";
import type { Proposal, Span } from "../schema";

export const RULES_ONLY_ENGINE = "rules-only";

/**
 * Keyword extraction used when no model is available. It only ever copies phrases
 * out of the message, and its output passes through the same gate as a model's.
 */
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** These count money and hardly anything else, so they need no currency beside them. */
const HEADS = "(?:users|visitors|people|customers|followers|views|words|products|downloads|students|subscribers|orders|guests|sq)";
const INDIAN = `\\d+(?:\\.\\d+)? ?(?:lakhs?|lacs?|crores?|hazaa?r)(?! ${HEADS}(?![\\p{L}]))`;
const MONEY = "(?:(?:rs\\.?|inr|usd|eur|gbp|\u20b9|\\$|\u20ac|\u00a3) ?\\d+(?:,\\d+)*(?:\\.\\d+)?(?: ?(?:k|lakhs?|million))?|\\d+(?:,\\d+)*(?:\\.\\d+)? ?(?:(?:k|lakhs?|crores?|million) ?)?(?:rs|inr|rupees|usd|dollars|eur|euros?|gbp|pounds)|" + INDIAN + ")";
/** "$60 per video" is not "$60". */
const UNIT = "(?:month|week|day|hour|hr|year|piece|page|video|post|photo|word|session|person|head|class|lesson|episode|article|issue|item|visit|image|reel|design)";
const PER = `(?: per [\\p{L}]+| each| an? ${UNIT}| ?/ ?${UNIT})?`;
/** "12k per month", "500 per class": a price, when what is counted has no name. "300 orders per month" has one. */
const RATE = `(?:\\d{1,3}(?:,\\d{3})+|\\d{3,}|\\d+(?:\\.\\d+)? ?k) ?(?:per |/ ?)${UNIT}`;
const TOTAL = `(?:total|all in|altogether)(?: (?:is|of|around|about|max|up ?to))*:? ?(?:\\d{1,3}(?:,\\d{2,3})+|\\d{4,}|\\d+ ?k)(?![\\d,.]*\\d)(?! ${HEADS}(?![\\p{L}]))`;
/** "around $1,200" is not "$1,200", and half a range is not a budget. */
const BUDGET = `between ${MONEY} and ${MONEY}|(?:(?:(?:can'?t|cannot) (?:spend|pay|go) (?:more than|over|above)|no more than|around|about|roughly|approx\\.?|approximately|under|below|up to|max(?:imum)?) )?(?:\\d[\\d,.]*k? ?(?:-|to) ?)?${MONEY}(?: ?(?:-|to) ?(?:${MONEY}|\\d[\\d,]*(?: ?(?:k|lakhs?|million))?))?${PER}`;
const SUM = "(?:\\d{1,3}(?:,\\d{2,3})+|\\d+(?:\\.\\d+)? ?(?:k|l|lakhs?|lacs?|crores?|hazaa?r|million)|(?!20[2-4]\\d(?!\\d))\\d{3,})(?![\\d,.]*\\d)";
/** "Budget 40k" names no currency, but there is no doubt what it is. With one, BUDGET quotes the amount alone. */
const NO_COUNT = "(?! ?(?:-|to) ?\\d)(?! ?(?:rs|inr|rupees|usd|dollars|eur|euros?|gbp|pounds|words|people|users|visitors|customers|products|pages|photos|items|hours|days|weeks)\\b)";
const BARE_BUDGET = `budget(?:'s)?:?(?: (?:is|strict|fixed|of|will be|around|about|roughly|approx\\.?|approximately|under|below|up to|max(?:imum)?|between))*:? ?(?:\\d{1,3} ?- ?)?${SUM}(?: ?(?:-|to|and) ?${SUM})?${NO_COUNT}(?: max(?:imum)?)?|${SUM} budget`;
const OS = "(?:ios|iphones?|ipads?|android)";
/** Who pays the client. After "Customers pick a slot," what they "can pay" is no budget. */
const PAYERS = "(?:customers?|clients?|users?|members?|guests?|shoppers?|buyers?|visitors?|subscribers?|attendees?|students?|patients?|parents?|people|everyone|they)";
/** "We can pay 8k", "Happy to spend up to 90k". Not "can pay 5000 artists", and not what the client's own customers pay. */
const CAN_PAY = `(?:(?:we|i)(?:['\u2019](?:m|re|d be)| am| are| would be)? |(?<=(?:^|[.!?;,:(\\n]) *)(?<!(?<![\\p{L}])${PAYERS}(?![\\p{L}])[^.!?;\\n]{0,80}, *))(?:can|could|will|happy to|able to|willing to|ready to) (?:pay|spend)(?: you)?(?: (?:up to|around|about|roughly|max(?:imum)?|at most))* (?:\\d{1,3} ?- ?)?${SUM}(?: ?(?:-|to) ?${SUM})?${NO_COUNT}(?! ?%)(?! (?!(?:for|per|a|on|in|to|at|if|but|and|or|all|total|max|each|now|then|upfront|maximum)\\b)[a-z])`;
const PLATFORMS = `${OS} first(?:,? (?:and |then )?${OS}(?: (?:later|next|second|after))?)?|${OS}(?:(?:, ?| and | & | ?/ ?)${OS})*(?: only)?`;
/** Up to two describing words, so "student testimonials" is kept whole. */
const NOUN = "(?:(?!(?:a|an|and|the|with|for|or|my|our|your|need|needs|want|include|add|some|any|of|to|in|on|is|are|like|then|also|we|have|has|make|build|simple|basic|modern|clean|nice|quick|fresh|sleek|minimal|no|not|without|skip|don't|i|you|they|will|can|should|must|send|provide|supply|share|give|write|upload|post)\\b)[\\p{L}]+[ -]){0,2}";

/** What people cannot do today is no refusal of it: "we can't log in anymore". */
const CANNOT = "(?<!(?:can'?t|cannot|can not|unable to|not able to|don'?t|never) )";
/** "Book an appointment online" */
const BOOKED = "(?:(?:an?|the|their) )?(?:appointments?|tables?|slots?|class(?:es)?|lessons?|sessions?|rooms?|tickets?|visits?|food)";

/** A site they already have, named only to say where the new part goes: "a chatbot for my website". */
/** "Wireframes for a meditation app" are not the app. */
const NOT_THEIRS =
  "(?<!(?<![\\p{L}])(?:wireframes?|mock-?ups?|screens|voice-?over|video|trailer|logo|ads?|photos?|icons?|flyer|chat ?bot|bot|button|form|page|gallery|map|plugin|widget|banner|calendar|checkout|section|search|blog|shop|chat|copy|feature|integration) (?:for|on|to|in|into|of) (?:(?:my|our) |an? (?:[\\p{L}-]+ )?))";

const PAGE = "(?:home ?page|home|about(?: us| me)?|services?|team|contact(?: us)?|blog|gallery|portfolio|pricing|prices|faqs?|menu|shop|testimonials|reviews|careers|events|news|courses?|products?|work|projects?|privacy(?: policy)?|terms)(?: ?\\([^)\\n]{1,30}\\))?";
/** "Home, About, Services (6 services), Team, Contact" is one answer: which pages there are. */
const PAGE_LIST = `${PAGE}(?: ?(?:,|/|&|\\+|,? and) ?${PAGE}){2,}(?: pages)?`;
const HANDS_OVER = "(?:photos?|pics|pictures|images|videos?|logo|content|text|copy|files?|menu|material) ";

const COUNT = "(?:\\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty)";

const LANGUAGE = "(?:english|hindi|urdu|marathi|tamil|telugu|kannada|malayalam|bengali|gujarati|punjabi|french|german|spanish|portuguese|italian|dutch|polish|russian|ukrainian|turkish|arabic|hebrew|chinese|mandarin|cantonese|japanese|korean|vietnamese|swedish|danish|norwegian|welsh)";
/** What the client hands over, and the words that say it is there. */
const SUPPLIED = "(?:(?:the |our |my |all |all the )?(?:footage|content|scripts?|copy|texts?|photos?|pics|pictures|files?|docs?|documents?|recordings?|artwork|measurements|drawings?|data))";
const IS_READY = "(?:(?:(?:is|are) )?(?:already )?attached|(?:is|are) (?:all |already |\\d+% )?(?:ready|done|there)(?: in (?:a |the |our |my )?google (?:docs?|drive|sheets?))?|(?:is|are) (?:all |already )?(?:on|in) (?:a |the |our |my )?(?:shared )?(?:(?:google )?drive|dropbox|wetransfer|google docs?)(?: (?:link|folder))?)";
/** "Our IT guy sets up the server". What the app or a bot of theirs does is no job for a person. */
const THEIR_PEOPLE = "our (?!(?:apps?|bots?|sites?|websites?|systems?|shops?|stores?|customers?|clients?|users?|visitors?|members?|guests?|students?|patients?|audience|company|business|products?|services?|competitors?|old|last|current)(?![\\p{L}]))(?:[\\p{L}]+ ){0,2}?[\\p{L}]+ (?:(?:will|can) (?:schedule|send|supply|provide|write|handle|print|shoot|film|set up|do|check|arrange|collect|host)|sets? up|handles|schedules?|supplies|provides|looks after)";
/** Counted things that set the size of the work. */
const COUNTED = "(?:words|slides|spreads|screens|lines|dishes|revisions?|rounds? of (?:changes|revisions|edits)|options|flavou?rs|(?:min(?:ute)?s?|sec(?:ond)?s?)(?=\\s*(?:[.,;!?)\\n]|$)| (?:each|max|long|at most|tops)(?![\\p{L}])))";

const RULES: Record<DimensionId, string[]> = {
  deliverables: [
    PAGE_LIST,
    `\\d+[ -]pages?(?: website| site)?`,
    `(?:landing|home|about|contact|course|product|service|menu|pricing|appointment|faq|team|staff|careers?|jobs?|membership|donations?|registration|booking|events?|news|testimonials?|reviews?|profile|volunteer|checkout)[ -]?pages?`,
    ...["websites?", "web ?site", "web app(?:lication)?", "mobile app", "app", "store"].map((theirs) => NOT_THEIRS + theirs), "portfolio(?: site| website)?", "online (?:store|shop|menu)",
    "dashboard", "(?<!with (?:my |our |the )?)logo(?! wall)", "brochure", "blog(?! posts?)", "(?:(?:whatsapp|ai|support) )?chat ?bot",
    "(?:packaging|product|bottle|jar) labels?", "packaging(?: design)?", "instagram (?:kit|templates?|posts)", "(?:photo |wedding )?album(?: of \\d+ pages)?(?! (?:drops?|(?:comes|is|goes) out|launch|release))",
    `(?<!(?:we|i) had (?:an? )?)${NOUN}(?:photographer|videographer|illustrator|copywriter|translator)`,
  ],
  features: [
    `(?:(?:online|pickup|contact|booking|enquiry|inquiry|order|registration|sign-?up|feedback|appointment|payment) ){1,3}(?:form|button|system|calendar)`,
    "whatsapp (?:(?:inquiry|enquiry|chat) )?(?:button|chat|link)", "newsletter", "live chat", "(?:photo |image )?gallery",
    "(?:sms|text|e-?mail|whatsapp|push) (?:reminders?|notifications?|alerts?|confirmations?)", "(?:reminders?|notifications?|alerts?|confirmations?) (?:by|via|on|over) (?:sms|text|e-?mail|whatsapp)",
    `${CANNOT}(?:book|order|pay|reserve|buy|register|apply|donate)(?: ${BOOKED})? (?:online|ahead)`, "(?:team|staff|trainer|teacher|coach|doctor|member|user) profiles?",
    "online (?:payments?|ordering|orders|booking)", "payment gateway", `${CANNOT}log[ -]?in`, "(?<!(?:i|we|you|u|they|people|users|customers|visitors|to|can|will|could|should) )search(?: bar| box)?(?! (?:for|someone|somebody|an?) )", "map", "forum", "captions", "subtitles", "thumbnails?", "multi-?language",
  ],
  content: [
    `${NOUN}(?:testimonials?|reviews|photos|videos|images|price list|case studies)`, "logo files?", "copywriting",
  ],
  timeline: [
    // "14 to 16 Nov" is three days, not one.
    `(?:\\d{1,2}(?:st|nd|rd|th)? ?(?:-|to|and|&) ?)?\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}(?: \\d{4})?`,
    `${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?: ?(?:-|to) ?\\d{1,2}(?:st|nd|rd|th)?(?=,? \\d{4}|\\s*(?:[.,;!?\\n]|$)))?(?:,? \\d{4})?`,
    `(?:by|before|until) (?:the )?(?:end|start|beginning) of ${MONTH}(?: \\d{4})?`,
    "\\d{4}-\\d{2}-\\d{2}", "\\d{1,2}/\\d{1,2}/\\d{2,4}", "(?<!(?<![\\p{L}])(?:call|chat|meeting|talk|talking|speaking|spoke|spoken|met|meet you|e-?mail|coffee|visit)(?: (?:with )?(?:you|us|me))? )(?:by|on|before) (?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day",
    `(?:by|before|on|till|until) (?:the )?\\d{1,2}(?:st|nd|rd|th)(?: of (?:next|this) month)?(?! (?:floor|birthday|anniversary|grade|class|standard|avenue|street|edition|${MONTH}))`,
    `(?:deadline|due|delivery|handover)(?: (?:is|by|on|before)|:)* (?:the )?\\d{1,2}(?:st|nd|rd|th)(?! (?:of )?${MONTH})`,
    `(?:with)?in ${COUNT} (?:hours|days|weeks|months)(?! (?:old|time|before|after|ago))`, `turnaround(?: (?:of|is|time|within)|:)* ${COUNT} (?:hours|days|weeks)`, `${COUNT} (?:hours|days|weeks) turnaround`,
    "(?:by|before) (?:black friday|cyber monday|christmas|diwali|eid|easter|thanksgiving|halloween|holi|new year(?:'s eve)?|valentine'?s day)",
  ],
  responsibilities: [
    "(?:(?:my|our) [\\p{L}]+ )?(?:(?:dr|mr|mrs|ms|prof)\\.? )?[\\p{L}]+(?: [\\p{L}]+)?(?: (?:in|from) [\\p{L}]+(?: [\\p{L}]+)?)? (?:signs? off|(?:will|must|has to) (?:sign off|approve)|approves)[^.!?,;]{0,40}",
    `(?:${HANDS_OVER})?(?:(?:i|we|you)'ll|(?:i|we|you|my (?:sister|brother|partner|team|wife|husband|assistant|designer)|our (?:team|designer|manager)) (?:will|can|should|must)) (?:send|provide|supply|write|handle|share|approve|host|maintain|manage|update)[^.!?,;\\n]{0,60}(?:(?<=(?<![\\p{L}])(?:by|before|until|in|the|end|end of|start of|of|on|next|this)) [^ .!?,;\\n]+){0,3}`,
  ],
  constraints: [
    BUDGET, BARE_BUDGET, CAN_PAY, RATE, TOTAL, PLATFORMS, "mobile[- ]friendly", "mobile[- ]responsive", "responsive", "wordpress", "shopify", "wix", "webflow",
    "gdpr", "wcag", "(?:no more than|at most|up to|maximum(?: of)?) \\d+ [\\p{L}]+",
  ],
  done: [
    "(?:finished|done|complete|successful|success is|happy) (?:when|once|if)[^.!?]{3,80}", "approved by [^.!?,;]{2,40}",
  ],
};

/** "The stickers are on the bikes since the summer": those are there already. */
const PRINTED = "(?:(?:business|visiting|menu) cards?|letterheads?|flyers?|leaflets?|posters?|stickers?|mood ?boards?)";
/**
 * Read as well when no model has answered. A model finds these by itself, so they would only repeat it.
 */
const WITHOUT_MODEL: Partial<Record<DimensionId, string[]>> = {
  deliverables: [`(?<!(?:the|our|my) )${PRINTED}`, `${PRINTED}(?! [^.!?\\n]{0,60}(?<![\\p{L}])(?:is|are|was|were|has|have)(?![\\p{L}]))`],
  features: [`${LANGUAGE} to ${LANGUAGE}(?:(?:, | and | & |, and )${LANGUAGE})*`, `in (?:both )?${LANGUAGE}(?:(?:, | and | & | \\+ |, and )${LANGUAGE})+`],
  content: [`${SUPPLIED} ${IS_READY}`],
  responsibilities: [
    `${THEIR_PEOPLE}[^.!?,;\\n]{0,40}`, `(?:text|copy|content|matter|material|photos|pictures|images|files|logo|script|artwork) (?:will be|is|are) (?:provided|supplied|sent|shared|written) by [^!?,;\\n]{2,40}?(?=(?<!(?:dr|mr|mrs|ms|prof))\\.|[!?,;\\n]|$)`,
    "(?:i|we)(?:'ll| will| can) (?:film|shoot|record|photograph|line up|post|collect|gather) (?:them|it|the|everything|all|you|our|my|feedback) ?[^.!?,;\\n]{0,60}?(?= and (?:you|u|send|then|share) |[.!?,;\\n]|$)",
    "(?:i|we)(?:'ll|'d)? (?!(?:can|could|want|need|should|would|don't|can't)(?![\\p{L}]))(?:[\\p{L}]+ ){1,5}(?:ourselves|myself)",
  ],
  constraints: [
    `(?<!budget (?:(?:of|is) )?)(?:(?:about|around|roughly|approx\\.?|up to) )?(?:\\d{1,3}(?:,\\d{3})+|\\d+)[ -]${COUNTED}(?: each)?`,
    `${COUNT} rounds? of (?:changes|revisions|edits|feedback)`,
    "(?<!(?:rs|inr) )a[3-6](?:,? (?:double[- ]sided|single[- ]sided|both sides|portrait|landscape))?", "(?:srt|svg|png|pdf|jpe?g|psd|eps|mp4|mp3|wav|vector|source) files?", "print[- ]ready (?:pdfs?|files?|artwork)",
  ],
  done: [
    "(?:approved|good to go) (?:when|once|if)[^.!?]{3,80}",
    // "Once Karen has approved the proofs in writing we're done". "After the season when we're done" says nothing one could check.
    "(?<!(?:know|say|ask|tell (?:me|us)|ping (?:me|us)) )(?:once|when|after|as soon as) (?!you (?:think|feel|reckon) )(?=[^.!?\\n]{0,90}(?:approv|sign|check|test|receiv|accept|agree|confirm|deliver|print|pass|works?(?![\\p{L}])|live(?![\\p{L}])))[^.!?\\n]{8,80}?,? (?:we're|we are|it's|it is|you're|you are|that's|the (?:job|project|work) is) (?:all )?(?:done|finished|complete)(?=\\s*(?:[.,;!?\\n]|$))",
  ],
};

/** What the client promises to hand over, such as "I will send the logo". */
export const SUPPLIES = /^(?!you\b).*\b(?:send|provide|supply|share)\b/i;
const MATERIAL = /^(?:logo|brochure)$/i;

const PAGES = new RegExp(`^${PAGE}$|${PAGE_LIST}`, "iu");
/** Whether a quote names pages, on its own or as a list. */
export const namesPages = (quote: string) => PAGES.test(quote.trim());

const LIMIT = new RegExp(`^(?:${RULES.constraints.join("|")})$`, "iu");

/** Whether a quote is nothing but a budget, platform or technical limit, such as "mobile-friendly". */
export const isLimit = (quote: string) => LIMIT.test(quote.trim());

/** "Flyers" in the subject and "a flyer" below are one thing. "Stickers" and "no sticker on the lid" are not. */
export function onceEach(text: string): (span: Span) => boolean {
  const known = new Map<string, Span[]>();
  let guard: ReturnType<typeof createNegationGuard> | undefined;
  const isRefused = (span: Span) => (guard ??= createNegationGuard(text)).isNegated(span);
  return (span) => {
    const thing = normal(text.slice(...span)).trim().replace(/(?<=\p{L}{3})s$/u, "");
    const others = known.get(thing) ?? [];
    if (others.some((o) => isRefused(o) === isRefused(span))) return false;
    known.set(thing, [...others, span]);
    return true;
  };
}

export function rulesOnly(text: string, alone = false): Proposal[] {
  const normalized = normalizeText(text);
  const proposals = (Object.keys(RULES) as DimensionId[]).flatMap((dimension) => {
    const isNew = onceEach(text);
    const spans = [...RULES[dimension], ...((alone && WITHOUT_MODEL[dimension]) || [])]
      .flatMap((p) => matchSpans(normalized, new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, "u")))
      .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    const kept: typeof spans = [];
    for (const s of spans) if (!kept.some((k) => s[0] < k[1] && s[1] > k[0])) kept.push(s);
    // A quote stands for every place it is found in, so once is enough.
    const said = new Set<string>();
    return kept
      .sort((a, b) => a[0] - b[0])
      .filter((span) => {
        const quote = normal(text.slice(...span)).trim();
        return !said.has(quote) && said.add(quote) && isNew(span);
      })
      .map((span) => text.slice(...span).trim())
      .map((quote): Proposal => ({ dimension, claim: quote, status: "Confirmed", sourceQuote: quote }));
  });
  const promised = proposals.filter((p) => p.dimension === "responsibilities" && SUPPLIES.test(p.sourceQuote!));
  const isMaterial = ({ sourceQuote }: Proposal) => MATERIAL.test(sourceQuote!) && promised.some((p) => p.sourceQuote!.includes(sourceQuote!));
  return proposals.map((p) => (p.dimension === "deliverables" && isMaterial(p) ? { ...p, dimension: "content" } : p));
}
