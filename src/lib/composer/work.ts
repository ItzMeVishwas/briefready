import type { DimensionId } from "../dimensions";

/** What kind of work the client asks for. It only chooses how the questions are worded, never what is true. */
export type Work = "web" | "software" | "job" | "photo" | "video" | "audio" | "writing" | "design" | "retouch" | "other";

const word = (list: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${list})(?![\\p{L}\\p{N}])`, "iu");

/** Something people open and use. Nobody clicks on a logo, a brochure or a video. */
export const USED = word("web|sites?|websites?|webpages?|pages?|apps?|applications?|stores?|shop|portal|platform|dashboard|tool|system|software|game|bot|extension|plugin|blog|marketplace|directory|crm|portfolio|menu|landing|online");
export const PAGE_ALONE = /^(?:the )?(?:home|pricing|about(?: us)?|blog|services?|contact(?: us)?|faqs?|team|gallery|careers|portfolio|testimonials|case studies)(?: page)?$/i;
/** "Connect our store to Zoho Books" is a job on something that exists, whatever it mentions. */
export const JOB = /^(?:please )?(?:connect|integrate|sync|link|edit|cut|trim|automate|migrat(?:e|ing)|mov(?:e|ing)|install|translate|proofread)\b/i;
export const HAS_PAGES = word("web ?sites?|sites?|landing pages?|web ?pages?|stores?|shop|portal|portfolio|marketplace");
/** Software people work in. It holds their own data, so the question is which data, not which photos. */
const WORKED_IN = word("screens?|prototypes?|bots?|chat ?bots?|crm|dashboard|tool|tracker|spreadsheet|calculator|system|software|extension|plugin|script|api|integration|automat\\p{L}+");
/** The thing is there already and needs repair, so its pages and purpose are known. */
export const REPAIR = /\b(?:fix(?:ed|es|ing)?|repair|slow|slowly|broken|bugs?|errors?|crash(?:es|ed|ing)?|stopped|not working|down|hacked)\b/i;

/** Work done on the day of an event, so that day is the date. */
export const AT_THE_EVENT = word("photo(?:graph\\p{L}*|s|shoots?)?|video(?:graph\\p{L}*|s)?|film(?:ing|ed)?|headshots?|shoot|decor|décor|decorations?|sound|lights?|lighting|anchor|dj|catering|caterer|band|mehendi|make-?up|host|planner|coordinat\\p{L}+|stage|tent|flowers|florist");
/** "A 3-minute film", "45 min episodes" */
export const HAS_LENGTH = /(?:\d|\b(?:one|two|three|four|five|ten|fifteen|twenty|thirty|forty|sixty|ninety))[- ]?(?:min(?:ute)?s?|sec(?:ond)?s?|s|hours?|hrs?)\b/i;
export const STARTS_WITH_A_VERB = /^(?:please )?(?:re-?(?:do|design|build|make|vamp|new|write)|build|make|create|design|develop|update|improve|get|need|want)\b/i;
const A_PICTURE = word("photos?|photographs?|pictures?|portraits?");
const MEND_PICTURE = word("repair|restor\\p{L}+|retouch\\p{L}*|torn|colou?ri[sz]\\p{L}+|colou?r it|enhance|clean up|fix");

const MADE: Array<[Work, RegExp]> = [
  ["audio", word("podcasts?|episodes?|jingles?|voice-?overs?|audio|songs?|tracks?|audiobooks?")],
  ["video", word("videos?|films?|reels?|animations?|animate|footage|clips?|trailers?|shorts|film")],
  ["photo", word("photograph\\p{L}*|photos?|pictures?|shoot|photoshoots?|portraits?|headshots?")],
  ["design", word("logos?|brand\\p{L}*|brochures?|flyers?|posters?|banners?|cards?|letterheads?|packag\\p{L}*|labels?|stickers?|signs?|signboards?|menus?|invitations?|guide|decks?|slides|book ?covers?|illustrations?|icons?|templates?|posts?|designs?|t-?shirts?")],
  ["writing", word("case stud(?:y|ies)|articles?|copy|copywriting|e-?books?|translat\\p{L}+|resume|cv|press releases?|newsletters?|descriptions?|white ?papers?|proofread\\p{L}*|blog posts?|captions?|speech|essays?")],
];

/** "Banner for our shop" is a banner. What stands before "for", "of" or "about" is the thing itself. */
export const headOf = (quote: string) => quote.split(/\s(?:for|of|about|to|with|on|in|from|at|by|that|which|where)\s/i)[0];

/** "Translate our manual, 48 pages" and "a photographer, album of 60 pages" count paper, not web pages. */
const TRADE = /^(?:translate|proofread|edit|cut|trim)\b|\b(?:photographer|videographer|illustrator|copywriter|translator)\b/i;

const ON_PAPER = word("brochures?|booklets?|leaflets?|flyers?|catalogues?|catalogs?|magazines?|manuals?|e-?books?|books?|zines?|programmes?|menu cards?");
const COUNTS_PAGES = /^\W*(?:\d+|one|two|three|four|five|six|eight|ten|twelve|sixteen) ?-?(?:sides?|pages?)\W*$/i;

export function workOf(asked: string[]): Work {
  // "A brochure, 8 pages" counts paper, not web pages.
  const quotes = asked.some((q) => ON_PAPER.test(headOf(q))) ? asked.filter((q) => !COUNTS_PAGES.test(q)) : asked;
  const heads = quotes.map(headOf);
  const repair = (q: string) => REPAIR.test(q) || JOB.test(q);
  const strong = heads.some((h, i) => HAS_PAGES.test(h) && !repair(quotes[i])) || heads.filter((h) => PAGE_ALONE.test(h) || /\bpages?\b/i.test(h)).length > 0 || heads.some((h, i) => word("apps?|applications?|games?|platform").test(h) && !repair(quotes[i]));
  if (strong && !(heads.some((h) => TRADE.test(h)) && !heads.some((h) => HAS_PAGES.test(h)))) return "web";
  if (quotes.some((q) => A_PICTURE.test(q)) && quotes.some((q) => MEND_PICTURE.test(q)) && !heads.some((h) => USED.test(h))) return "retouch";
  // "Translate our menu" and "edit 8 videos" name a trade. "Connect our store to Zoho" does not.
  // The first thing they ask for names the work. "Newsletter, with a photo of the week" is writing.
  const made = heads.flatMap((h) => MADE.find(([, kind]) => kind.test(h))?.[0] ?? [])[0];
  if (made && !heads.some((h) => WORKED_IN.test(h)) && !quotes.some((q) => REPAIR.test(q))) return made;
  if (quotes.length > 0 && quotes.some(repair) && quotes.every((q) => repair(q) || !USED.test(q))) return "job";
  if (heads.some((h) => WORKED_IN.test(h))) return "software";
  return heads.some((h) => USED.test(h)) || quotes.length === 0 ? "web" : (made ?? "other");
}

interface Wording {
  ask: string;
  /** What a useful answer looks like, for the empty box. It is judged like any other answer. */
  example: string;
}
const NOT_A_SITE: Omit<Record<Work, { use: Wording; useWithLength?: Wording; content: Wording }>, "web"> = {
  design: {
    use: { ask: "Where will it be used, and which sizes or file formats do you need?", example: "on our sign, stickers and Instagram, as SVG and PNG" },
    content: { ask: "What exact wording should go on it, and do you have any artwork we should work from?", example: "just the name \u201cPriya\u2019s Kitchen\u201d, and I have a sketch" },
  },
  photo: {
    use: { ask: "Which moments, people or products must be in the pictures?", example: "the ceremony, both families, and the couple at sunset" },
    content: { ask: "Do you have a shot list, a schedule or example pictures we should work from?", example: "the schedule is ready, and I will send five example pictures" },
  },
  video: {
    use: { ask: "Where will it be shown, and how long should it be?", example: "on YouTube and Instagram, two minutes at most" },
    useWithLength: { ask: "Where will it be shown?", example: "at the gala, and then on our website" },
    content: { ask: "Which footage, music, logos and text do you already have, and what still needs to be made?", example: "all the footage is on Drive, the music is not chosen" },
  },
  audio: {
    use: { ask: "Where will it be published, and how long should it be?", example: "on Spotify, about 40 minutes for each episode" },
    useWithLength: { ask: "Where will it be published?", example: "on Spotify and on our website" },
    content: { ask: "Which recordings and music do you already have, and what still needs to be made?", example: "the recordings are ready, the intro music is not" },
  },
  writing: {
    use: { ask: "Who will read it, and where will it be published?", example: "new customers, on our website and in a leaflet" },
    content: { ask: "Which notes, facts or earlier texts should we work from?", example: "our old brochure and a two-page list of facts" },
  },
  job: {
    use: { ask: "What should work when this is done that does not work today?", example: "customers can pay by card again on a phone" },
    content: { ask: "Which logins, files or error messages can you send us?", example: "the admin login and two screenshots of the error" },
  },
  software: {
    use: { ask: "What should people be able to do on it, beyond reading the content?", example: "add a customer and see open deals" },
    content: { ask: "Which existing data, files or accounts does it have to work with?", example: "one Excel file with 300 customers" },
  },
  retouch: {
    use: { ask: "How will you use the picture, and how large should it be?", example: "printed and framed, 30 by 40 cm" },
    content: { ask: "What is the best copy you can send, and do you have another picture we can compare it with?", example: "I will scan the print, and I have one more photo of him" },
  },
  other: {
    use: { ask: "What is it for, and who is it for?", example: "it holds 12 bottles, for the staff behind the bar" },
    content: { ask: "What material do you already have for it, and what still needs to be made?", example: "the drawing is ready, the wood is not bought yet" },
  },
};

export const questionOfUse = (work: Exclude<Work, "web">, lengthKnown = false) => ((lengthKnown && NOT_A_SITE[work].useWithLength) || NOT_A_SITE[work].use).ask;
export const contentQuestion = (work: Exclude<Work, "web">) => NOT_A_SITE[work].content.ask;

const EXAMPLE_OF = new Map(Object.values(NOT_A_SITE).flatMap(({ use, useWithLength, content }) => [use, ...(useWithLength ? [useWithLength] : []), content]).map(({ ask, example }) => [ask, example]));
export const exampleForQuestion = (question: string): string | undefined => EXAMPLE_OF.get(question.trim());

/** What to ask about an item that is mentioned, but not specific enough. */
export const EXACTLY: Record<DimensionId, string> = {
  deliverables: "What exactly should we hand over when it is done?",
  features: "What exactly should it do?",
  content: "What exactly do you have, and what do we need to make?",
  timeline: "Which exact date is that?",
  responsibilities: "Who exactly does what there?",
  constraints: "What exactly is the limit there?",
  done: "What exactly has to be true for that?",
};
