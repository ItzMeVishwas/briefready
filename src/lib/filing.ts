import type { DimensionId } from "./dimensions";
import { isLimit } from "./fallback/rulesOnly";
import { nearStart } from "./gate/sentences";
import type { ReviewItem, Span, VagueCategory, VagueTerm } from "./schema";

/** Wording that says when the work counts as finished, or who decides that. */
export const FINISH_LINE =
  /\b(?:(?:done|finished|completed?|successful|success is|happy|accepted) (?:when|once|if|after)|(?:approved|accepted) by|approval (?:by|from)|sign(?:s|ed)?\b.{0,8}\boff|good to go (?:when|once|if|after)|(?:when|once|after|as soon as) (?!you (?:think|feel|reckon)\b).{3,80}\b(?:we|you|it|that|(?:job|project|work))(?:['\u2019](?:re|s)| are| is) (?:all )?(?:done|finished|complete)|(?:when|once|after|until) .{1,60}\b(?:(?:approve|accept)[sd]?|says? (?:yes|ok(?:ay)?)|(?:is|are) (?:happy|satisfied)))\b/i;
/** "I consider this done when A and B": the model may quote A or B on its own. */
const FINISH_BEFORE = /\b(?:done|finished|completed?|successful|success is|happy|accepted|approved|good to go) (?:when|once|if|after)\b/i;

/** "$60 per video", "Rs 5,000 a month". */
const PRICE =
  /^(?:(?:rs\.?|inr|usd|eur|gbp|[\u20b9$\u20ac\u00a3]) ?\d[\d,.]*k?|\d[\d,.]*k? ?(?:rs|inr|rupees|usd|dollars|eur|euros|gbp|pounds))\b.{0,24}$/i;
const ROUNDS = /\b(?:rounds? of (?:revisions?|changes|feedback|edits)|\d+ revisions?)\b/i;
/** "I'll write the product descriptions myself" says who does it. */
const PROMISE = /^(?:i|we|you)(?:['\u2019]ll| will) (?:\w+ )?(?:write|send|provide|supply|share|upload|prepare|make|take|record|give)\b/i;
/** "The logo is ready", "we already have a logo": the client brings it, so nobody has to make it. */
const MATERIAL = /^(?:the |our |a |an )?(?:new )?(?:logo|brochure|photos?|pictures|images|texts?|copy|menu)$/i;
const IS_THERE = /^ (?:is|are) (?:already |all )?(?:ready|done|finished|attached|below|here)\b/i;
const HAVE_IT = /\b(?:i|we)(?: already have|['\u2019]ve| have) (?:already )?(?:got )?(?:a |an |the |our )?$/i;
/** Material the client says is there. It has to be known before the gate judges it, or "already have" reads as "did not ask for it". */
export const bringsIt = (text: string, quote: string, [start, end]: Span): boolean =>
  MATERIAL.test(quote) && (IS_THERE.test(text.slice(end)) || HAVE_IT.test(text.slice(nearStart(text, start), start)));
/** "Videos will be ready next month", "Copy is ready": what the client brings, and at best the day it comes. */
const MATERIAL_COMES = /^(?:the |our |my |all |all the )?(?:[\p{L}]+ )?(?:logo|brochure|photos?|pictures|pics|images|videos?|footage|texts?|copy|content|menu|files?|assets?)\b.{0,30}\b(?:is|are|will be|arrives?|comes?|will (?:come|arrive|follow))\b/iu;
/** "Text will be provided by Dr. Rao" says who. "Sent by Friday" says when. */
const SAYS_BY_WHOM = /\b(?:provided|supplied|sent|shared|written|handled) by (?!\d|(?:the )?(?:end|start|beginning|middle|\d)|next|this|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b)/i;
/** "My tea brand 'Chai Theory'" is a name to use. It is nobody's job. */
const NAMED_BUSINESS = /^(?:my|our) (?:[\p{L}-]+ ){1,4}['"\u2018\u201c][^'"\u2019\u201d]+['"\u2019\u201d]$/iu;
/** "My sister will send photos and text by this weekend" says who does what, and only then when. */
const SOMEONE_SENDS = /^(?:my|our|the|i|we|he|she|they)\b.*\b(?:will|['\u2019]ll) (?:send|share|provide|supply|upload|bring)\b/i;
const SOURCE_FILES = /^(?:the |all |all the )?(?:source|raw|original|editable|vector|figma|psd|svg|ai) files?$/i;
const APPROVES_WITHIN = /\bapproves?\b.*\bwithin\b/i;
/** Where something runs or is stored, which limits the work and is nobody's job. */
const SYSTEM =
  /\b(?:postgres(?:ql)?|mysql|mongodb|sqlite|firebase|supabase|aws|azure|google cloud|php|laravel|django|rails|node(?:\.?js)?|react|next\.?js|vue|angular|flutter|swift|kotlin|wordpress|shopify|webflow|wix|squarespace)\b/i;
const SOMEONE_DOES = /\b(?:will|'ll|\u2019ll|can|should|must|sends?|provides?|supplies|writes?|gives?|handles?|manages?|approves?|maintains?|hosts?)\b/i;

/**
 * Which part of the brief a proven quote belongs to. Models file some points oddly, and a point in the wrong part
 * hides a question: a favourite colour is not the finish line, and a price is nobody's responsibility.
 * Only the place changes here, never the words or the status.
 */
export function fileUnder(text: string, item: ReviewItem): DimensionId {
  const { dimension, sourceQuote: quote, span } = item;
  if (!quote || !span) return dimension;
  if (dimension === "done") {
    // Taste words stay here as a standard nobody has measured yet. They are Unclear, so the sign-off question is still asked.
    if (item.status === "Unclear" && !item.exclusionFlag && !isLimit(quote)) return "done";
    const isFinish = !isLimit(quote) && (FINISH_LINE.test(quote) || FINISH_BEFORE.test(text.slice(nearStart(text, span[0]), span[0])));
    return isFinish ? "done" : "constraints";
  }
  if (dimension === "deliverables" && bringsIt(text, quote, span)) return "content";
  if (dimension === "constraints" && /^(?:timeline|deadline|date|schedule|timing)\b.*\bflexible$/i.test(quote)) return "timeline";
  if (dimension === "constraints" && SOURCE_FILES.test(quote)) return "deliverables";
  if (dimension === "timeline" && (APPROVES_WITHIN.test(quote) || SOMEONE_SENDS.test(quote))) return "responsibilities";
  if ((dimension === "timeline" || dimension === "responsibilities") && MATERIAL_COMES.test(quote) && !SAYS_BY_WHOM.test(quote)) return "content";
  if (dimension === "responsibilities" && NAMED_BUSINESS.test(quote)) return "content";
  if (PRICE.test(quote) || ROUNDS.test(quote)) return "constraints";
  if (dimension === "content" && PROMISE.test(quote)) return "responsibilities";
  // "Easy for our staff to update" asks something of the site, not of the staff.
  if (dimension === "responsibilities" && /^(?:be )?easy\b/i.test(quote)) return "constraints";
  if (dimension === "responsibilities" && SYSTEM.test(quote) && !SOMEONE_DOES.test(quote)) return "constraints";
  return dimension;
}

const HOME: Record<VagueCategory, DimensionId> = {
  style: "done",
  scope: "constraints",
  comparison: "deliverables",
  budget: "constraints",
  urgency: "timeline",
  "soft-date": "timeline",
};

/** "Modern" in "a modern website" describes the website, so it is listed with it. On its own it is a standard for the whole job. */
export function fileVague(text: string, term: VagueTerm, facts: ReviewItem[]): DimensionId {
  if (term.category !== "style") return HOME[term.category];
  const described = facts.find(
    ({ span, dimension }) =>
      span && (dimension === "deliverables" || dimension === "features") && span[0] >= term.end && span[0] - term.end <= 60 &&
      /^\s+(?:(?!(?:and|or|with|for|but|to|on)\b)[\p{L}-]+\s+)?$/iu.test(text.slice(term.end, span[0])),
  );
  return described?.dimension ?? HOME.style;
}
