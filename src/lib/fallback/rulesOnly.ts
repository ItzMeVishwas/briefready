import type { DimensionId } from "../dimensions";
import { matchSpans, normalizeText } from "../gate/normalize";
import type { Proposal } from "../schema";

export const RULES_ONLY_ENGINE = "rules-only";

/**
 * Keyword extraction used when no model is available. It only ever copies phrases
 * out of the message, and its output passes through the same gate as a model's.
 */
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const MONEY = "(?:(?:rs\\.?|inr|usd|eur|gbp|\u20b9|\\$|\u20ac|\u00a3) ?\\d+(?:,\\d+)*(?:\\.\\d+)?(?: ?(?:k|lakhs?|million))?|\\d+(?:,\\d+)*(?:\\.\\d+)? ?(?:(?:k|lakhs?|crores?|million) ?)?(?:rs|inr|rupees|usd|dollars|eur|euros?|gbp|pounds))";
/** "around $1,200" is not "$1,200", and half a range is not a budget. */
const BUDGET = `between ${MONEY} and ${MONEY}|(?:(?:(?:can'?t|cannot) (?:spend|pay|go) (?:more than|over|above)|no more than|around|about|roughly|approx\\.?|approximately|under|below|up to|max(?:imum)?) )?${MONEY}(?: ?(?:-|to) ?(?:${MONEY}|\\d[\\d,]*(?: ?(?:k|lakhs?|million))?))?`;
/** Up to two describing words, so "student testimonials" is kept whole. */
const NOUN = "(?:(?!(?:a|an|and|the|with|for|or|my|our|your|need|needs|want|include|add|some|any|of|to|in|on|is|are|like|then|also|we|have|has|make|build|simple|basic|modern|clean|nice|quick|fresh|sleek|minimal|no|not|without|skip|don't|i|you|they|will|can|should|must|send|provide|supply|share|give|write|upload|post)\\b)[\\p{L}]+[ -]){0,2}";

const RULES: Record<DimensionId, string[]> = {
  deliverables: [
    `\\d+[ -]pages?(?: website| site)?`,
    `(?:landing|home|about|contact|course|product|service|menu|pricing|appointment|faq)[ -]?pages?`,
    "websites?", "web ?site", "web app(?:lication)?", "mobile app", "app", "portfolio(?: site| website)?", "online (?:store|shop|menu)",
    "dashboard", "logo", "brochure", "blog", "store",
  ],
  features: [
    `(?:(?:online|pickup|contact|booking|enquiry|inquiry|order|registration|sign-?up|feedback|appointment|payment) ){1,3}(?:form|button|system|calendar)`,
    "whatsapp (?:(?:inquiry|enquiry|chat) )?(?:button|chat|link)", "newsletter", "live chat", "(?:photo |image )?gallery",
    "online (?:payments?|ordering|orders|booking)", "payment gateway", "log[ -]?in", "search(?: bar)?", "map", "forum", "multi-?language",
  ],
  content: [
    `${NOUN}(?:testimonials?|reviews|photos|videos|images|price list|case studies)`, "logo files?", "copywriting",
  ],
  timeline: [
    `\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}(?: \\d{4})?`, `${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?`,
    "\\d{4}-\\d{2}-\\d{2}", "\\d{1,2}/\\d{1,2}/\\d{2,4}", "(?:by|on|before) (?:next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day",
  ],
  responsibilities: [
    "(?:(?:i|we|you)'ll|(?:i|we|you|my (?:sister|brother|partner|team|wife|husband|assistant|designer)|our (?:team|designer|manager)) (?:will|can|should|must)) (?:send|provide|supply|write|handle|share|approve|host|maintain|manage|update)[^.!?,;]{0,60}",
  ],
  constraints: [
    BUDGET, "mobile[- ]friendly", "mobile[- ]responsive", "responsive", "wordpress", "shopify", "wix", "webflow",
    "gdpr", "wcag", "(?:no more than|at most|up to|maximum(?: of)?) \\d+ [\\p{L}]+",
  ],
  done: [
    "(?:finished|done|complete|successful|success is|happy) (?:when|once|if)[^.!?]{3,80}", "approved by [^.!?,;]{2,40}",
  ],
};

/** What the client promises to hand over, such as "I will send the logo". */
export const SUPPLIES = /^(?!you\b).*\b(?:send|provide|supply|share)\b/i;
const MATERIAL = /^(?:logo|brochure)$/i;

const LIMIT = new RegExp(`^(?:${RULES.constraints.join("|")})$`, "iu");

/** Whether a quote is nothing but a budget, platform or technical limit, such as "mobile-friendly". */
export const isLimit = (quote: string) => LIMIT.test(quote.trim());

/** "Maybe a gallery" is an idea, not a decision. */
const UNDECIDED = /\b(?:maybe|perhaps|possibly|might (?:want|need|add|like)|thinking (?:about|of)|considering)\s+(?:(?:an?|the|some|adding)\s+)*$/i;

export function rulesOnly(text: string): Proposal[] {
  const normalized = normalizeText(text);
  const proposals = (Object.keys(RULES) as DimensionId[]).flatMap((dimension) => {
    const spans = RULES[dimension]
      .flatMap((p) => matchSpans(normalized, new RegExp(`(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`, "u")))
      .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    const kept: typeof spans = [];
    for (const s of spans) if (!kept.some((k) => s[0] < k[1] && s[1] > k[0])) kept.push(s);
    return kept
      .sort((a, b) => a[0] - b[0])
      .map(([start, end]): Proposal => {
        const quote = text.slice(start, end).trim();
        return { dimension, claim: quote, status: UNDECIDED.test(text.slice(0, start)) ? "Unclear" : "Confirmed", sourceQuote: quote };
      });
  });
  const promised = proposals.filter((p) => p.dimension === "responsibilities" && SUPPLIES.test(p.sourceQuote!));
  const isMaterial = ({ sourceQuote }: Proposal) => MATERIAL.test(sourceQuote!) && promised.some((p) => p.sourceQuote!.includes(sourceQuote!));
  return proposals.map((p) => (p.dimension === "deliverables" && isMaterial(p) ? { ...p, dimension: "content" } : p));
}
