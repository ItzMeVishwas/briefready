import type { VagueCategory, VagueTerm } from "../schema";
import { matchSpans, normalizeText } from "../gate/normalize";
import { nearStart, wordsBefore } from "../gate/sentences";

interface Entry {
  category: VagueCategory;
  risk: string;
  patterns: string[];
}

const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";
const PERIOD = "(?:week|month|quarter|year)";

/** "We run a small bakery" describes the client, not the size of the work. */
const ORGANISATION = "(?:business|company|team|firm|studio|agency|startup|start-up|bakery|cafe|café|restaurant|salon|clinic|gym|hotel|school|shop|store|boutique|charity|ngo|family|town|village)(?! (?:site|website|page|app|portal))";

const LEXICON: Entry[] = [
  {
    category: "style",
    risk: "Taste word with no reference. Risk: repeated design rounds because nobody agreed what it looks like.",
    patterns: [
      "modern", "contemporary", "clean", "fresh", "sleek", "(?<!(?:would|'d) be )nice", "cool", "elegant", "stylish", "classy",
      "beautiful", "attractive", "eye-catching", "premium", "professional(?:-looking)?", "minimal(?:ist)?",
      "unique", "engaging", "good-looking", "high[- ]quality",
      "something (?:more |less )?(?:warmer|cooler|bolder|brighter|darker|lighter|softer|fresher|cleaner|simpler|nicer|better|fun|modern|elegant|exciting|professional|unique|special|different)",
      // "Easier" and "cleaner" compare with something nobody has named.
      "(?:[\\p{L}]+er and )?(?:lighter|(?<!(?:\\ba|the|our|my|your|vacuum|window|street) )cleaner(?!['s])|easier|simpler|smoother|nicer|fresher|bolder|brighter|warmer|sharper|friendlier|slicker)(?: and (?:fast|quick|light|clean|eas|simpl|smooth|nic|fresh|bright)i?er)?(?! than \\d)",
      "calm(?:ing)?(?: and [\\p{L}]+)?", "(?:seo|speed|performance|quality) (?:should|must|has to|needs to) be (?:very |really )?(?:good|great|excellent|strong|top)", "(?:good|great|strong) seo",
      "cute", "trendy", "catchy", "vibrant", "luxurious", "funky", "badhiya", "shan+daar", "ach?chh?[aei]",
      "not like (?:those|these|the|other|some|your)(?: [\\p{L}-]+){1,3}",
      "(?:nothing|not) too (?!much|many|long|big|large|compl|expensive|pricey|costly|urgent|soon|late|sure|far|hard|worried|fussed)[\\p{L}-]+",
    ],
  },
  {
    category: "style",
    risk: "No measure of ease is given. Risk: the client can reject finished work as \u201cnot easy enough\u201d.",
    patterns: ["user[- ]friendly", "easy to use", "easy-to-use", "easy (?:for [\\p{L} ]{2,30} )?to (?:use|update|manage|edit|maintain|navigate|understand|run|operate|handle|learn|set up|change|work with)", "intuitive", "seamless", "smooth"],
  },
  {
    category: "scope",
    risk: "Size is undefined. Risk: features get added later because \u201csimple\u201d never said what is left out.",
    patterns: [
      "simple", "basic", "standard", "flexible", `small(?! (?:[\\p{L}-]+ )?${ORGANISATION})`, "a few", "a couple of", "some kind of",
      "etc", "and so on", "and more", "something like", "nothing fancy", "nothing complicated",
      "(?:nothing|not) too (?:much|long|big|large|complicated|complex)", "not too many(?: [\\p{L}-]+)?",
    ],
  },
  {
    category: "urgency",
    risk: "Urgent, but no date. Risk: the client expects it sooner than you planned, and quality checks get cut.",
    patterns: [
      "as soon as possible", "asap+", "quick(?:ly)?(?! (?:one|question|q|note|chat|call|update|message)(?![\\p{L}]))", "fast+(?![- ]food)", "(?:fast|quick)er(?! than (?:\\d|a second))", "urgent(?:ly)?", "immediately",
      "right away", "in a hurry", "rush(?:ed)?", "jald(?:i|se jald)(?! nah)", "turant", "(?:(?:ideally|preferably|or|even) )?soon(?:er|est)?",
    ],
  },
  {
    category: "soft-date",
    risk: "Not a fixed date. Risk: each side plans around a different launch day.",
    patterns: [
      `(?:(?:sometime|some time|around|maybe|probably|hopefully|early|late) )?(?:next|this) ${PERIOD}(?!['\u2019]s)(?: if possible| hopefully| or so| maybe)?`,
      `(?:sometime|around|early|mid|late|by early|by late)[- ](?:in )?${MONTH}(?! \\d)`,
      `(?:maybe|probably|hopefully|around|roughly|approximately) (?:on |by )?(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)`,
      "(?:early|mid|late|end of|start of|beginning of)[- ](?:the |this |next )?(?:spring|summer|autumn|winter|month|year)",
      "(?:in |within )?(?:a|the next) (?:few|couple of) (?:days|weeks|months)",
      "before (?:the |our |my |your )?(?:[\\p{L}-]+ ){1,2}(?:opens?|starts?|begins?|launch(?:es)?|season)(?! on (?:the )?\\d)",
      "(?:timeline|deadline|date|schedule|timing)(?: is|'s)? (?:very |quite |pretty |fairly )?flexible", "flexible (?:timeline|deadline|dates?|schedule)",
      "before (?:the )?(?:spring|summer|autumn|winter|monsoon)(?! \\d)",
      "(?:if|when|whenever) possible", "sometime", "at some point", "eventually", "whenever",
    ],
  },
  {
    category: "soft-date",
    risk: "No calendar date, and \u201cnext\u201d can mean two different weeks. Risk: each side plans around a different launch day.",
    patterns: ["next (?:mon|tues|wednes|thurs|fri|satur|sun)day(?: if possible| hopefully| or so| maybe)?"],
  },
  {
    category: "budget",
    risk: "No figure behind it. Risk: the quote lands far from what the client had in mind.",
    patterns: [
      // "Cheap Android phones" are what people use, not what the work may cost.
      "cheap(?:ly|er)?(?! (?:(?:android|smart|mobile|old|older|slow) )?(?:phones?|smartphones?|devices?|laptops?|tablets?|computers?|hardware|internet)(?![\\p{L}]))", "sast[aei]", "affordable", "low[- ]cost", "budget[- ]friendly", "inexpensive",
      "(?:low|small|tight|limited|reasonable) (?:budget|price|cost)", "reasonabl[ey]", "(?:nothing|not) too (?:expensive|pricey|costly)",
      "budget(?: is|'s)?(?: (?:very|really|quite|pretty|super|so|a bit|kinda))? (?:tight|low|small|limited|flexible|open|negotiable)", "flexible budget",
    ],
  },
];

/** "If it goes well we'd look at Android next year": a date, but not for this work. */
const SECOND_PHASE = /(?<![\p{L}])(?:we|i|they)(?:['\u2019](?:d|ll)| would| will| may| might| could)? (?:(?:maybe|probably|possibly|then) )?(?:look at|look into|think about|consider|revisit|get to) (?![^.!?;,\n]*(?:launch|live|start|build|open))[^.!?;,\n]{1,40}$/iu;
const LOOKS = /(?<![\p{L}])(?:looks?|looking|feels?|seems?|sounds?) (?:(?:so|too|very|really|a bit|kind of) )*$/iu;
const ONLY_POLITE = /(?<![\p{L}])(?:to|toh?|bahut|kitna) $/iu;

const COMPILED = LEXICON.map((entry) => ({
  ...entry,
  regex: new RegExp(`(?<![\\p{L}\\p{N}])(?:${entry.patterns.join("|")})(?![\\p{L}\\p{N}])`, "u"),
}));

/** "No rush" and "not urgent" say the opposite of urgent, so they are no reason to ask for a sooner date. */
const HOW_FAST = /\bhow\s+$/i;
/** "14 Feb next year" is a date, so "next year" is not a soft one. */
const DATE_BEFORE = new RegExp(`(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.? \\d{1,2}(?:st|nd|rd|th)?,? )(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?,? )?$`, "i");
const NOT_URGENT = /(?:\b(?:no|not|never|without)|n['\u2019]?t)\s+(?:(?:an?|any|in|need|to|really|super|very|that|so|too)\s+)*$/i;

/** "Should open fast" is about the site, not about the deadline. */
const SPEED_WORD = /^(?:fast+(?:er)?|quick(?:ly|er)?)$/i;
const SPEED_BEFORE = /(?:\b(?:loads?|loading|opens?|opening|runs?|running|responds?)|\b(?:site|website|pages?|app|it) (?:should|must|has to|needs to|to) (?:be|feel))\s+(?:(?:very|really|super|so)\s+)?$/i;
const SPEED_AFTER = /^[\s-](?:loading|load times?|website|site|pages?|checkout|search|on (?:mobile|phones?|slow))\b/i;
const SPEED: Pick<Entry, "category" | "risk"> = {
  category: "style",
  risk: "No number behind it. Risk: the client can reject finished work as \u201cnot fast enough\u201d.",
};

/** "Skip the sponsor page this year": the time belongs to what is left out, so it is no date for the project. */
const LEFT_OUT_THEN =
  /\b(?:skip|drop|no|without|exclude|leave out|forget|(?:don['\u2019]?t|do not) (?:need|want|include|add|build))\s+(?:(?!(?:launch|live|deliver|finish|rush|later|less|more|fewer|longer|than|problem|it|before|by|until|till|to|but|and|fail|delay|doubt|question)\b)[\p{L}'\u2019-]+\s+){1,5}$/iu;
export const isLeftOutMoment = (text: string, start: number) => LEFT_OUT_THEN.test(wordsBefore(text, start));

const KNOWN = "uber|ola|airbnb|amazon|flipkart|netflix|instagram|facebook|tinder|zomato|swiggy|whatsapp|tiktok|youtube|linkedin|twitter|spotify|etsy|shopify|notion|slack|trello|apple|google|canva|duolingo|doordash|ebay|reddit|pinterest|myntra|paytm|craigslist|upwork|fiverr|booking\\.com";
const PRODUCT = `(?:\\p{Lu}[\\p{L}\\p{N}&'\u2019.-]*[\\p{L}\\p{N}](?:[ ]\\p{Lu}[\\p{L}\\p{N}]+){0,2}|(?:${KNOWN})(?![\\p{L}\\p{N}]))`;
/** "An app like Uber", "an Airbnb clone". Names need their capital here, so this reads the original text. */
const COMPARISONS = [
  new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:[Jj]ust|[Ee]xactly|[Ss]omething) )?(?:[Ll]ike|[Ss]imilar to|[Aa] clone of|[Cc]lone of) (?:an? )?${PRODUCT}(?: (?:or|and) ${PRODUCT})?`, "gu"),
  new RegExp(`(?<![\\p{L}\\p{N}]|[Ll]ike )${PRODUCT}(?: clone|-like| for (?=dog|pet|home|farm|student|doctor|local)[\\p{L}]+)(?![\\p{L}\\p{N}])`, "gu"),
];
/** "Like magicbricks but only for Kochi": the "but" shows that a product is meant, even without its capital letter. */
const LIKE_BUT = /(?<![\p{L}\p{N}])(?:like|similar to) (?!(?:this|that|it|these|those|them|to|the|a|an|your|you|we|i)\b)[\p{L}\p{N}][\p{L}\p{N}.]+(?= but (?:only|just|for|with|without|in|smaller|simpler|cheaper)(?![\p{L}]))/gu;
/** "We'd like Priya to check it" and "tools like Slack" compare nothing. */
const NOT_A_COMPARISON = /(?:['\u2019]d|\b(?:would|we|i|you|they|people|users?|customers?|clients?|partner|also|both|really|tools|platforms|software|services|channels|cities|days|holidays|not))\s+$/i;
const COMPARISON: Pick<Entry, "category" | "risk"> = {
  category: "comparison",
  risk: "Another product is not a list of features. Risk: the client expects all of it for the price of a first version.",
};

/** "The design should feel like Linear" is about taste, not about copying what Linear does. */
const ABOUT_LOOKS = /\b(?:designs?|look|looks|looking|feels?|styled?|vibe)\b[^.!?\n]{0,14}$/i;
const LOOKS_LIKE: Pick<Entry, "category" | "risk"> = {
  category: "style",
  risk: "Names a design, not what they like about it. Risk: repeated design rounds because \u201clike\u201d means something else to each side.",
};

/** Finds vague wording with exact offsets. When matches overlap, the longest phrase wins. */
export function scanAmbiguity(text: string): VagueTerm[] {
  const normalized = normalizeText(text);
  const comparisons = [...COMPARISONS, LIKE_BUT].flatMap((pattern) =>
    Array.from(text.matchAll(pattern), (m) => ({ start: m.index, end: m.index + m[0].length, ...COMPARISON })),
  )
    .filter(({ start }) => !NOT_A_COMPARISON.test(wordsBefore(text, start)))
    .map((term) => (ABOUT_LOOKS.test(wordsBefore(text, term.start)) ? { ...term, ...LOOKS_LIKE } : term));
  const words = COMPILED.flatMap(({ regex, category, risk }) =>
    matchSpans(normalized, regex)
      .filter(([start]) => category !== "urgency" || (!NOT_URGENT.test(wordsBefore(text, start)) && !HOW_FAST.test(wordsBefore(text, start))))
      // "No stock photos, they look cheap" is about taste, and "mil jaye to accha" is only polite.
      .filter(([start]) => category !== "budget" || !LOOKS.test(wordsBefore(text, start)))
      .filter(([start, end]) => category !== "style" || !ONLY_POLITE.test(wordsBefore(text, start)) || !/^(?:ach?chh?a|nice)$/i.test(text.slice(start, end)))
      .filter(([start, end]) => !/^nice$/i.test(text.slice(start, end)) || !/^[- ](?:to have|extra|bonus|addition)(?![\p{L}])/iu.test(text.slice(end)))
      .filter(([start]) => category !== "soft-date" || !(isLeftOutMoment(text, start) || SECOND_PHASE.test(wordsBefore(text, start)) || DATE_BEFORE.test(wordsBefore(text, start))))
      .map(([start, end]) => {
        const isSpeed = SPEED_WORD.test(text.slice(start, end)) && (SPEED_BEFORE.test(wordsBefore(text, start)) || SPEED_AFTER.test(text.slice(end)));
        return { start, end, category, risk, ...(isSpeed && SPEED) };
      }),
  );
  const found = [...words, ...comparisons].sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);

  const kept: typeof found = [];
  for (const candidate of found) {
    if (!kept.some((k) => candidate.start < k.end && candidate.end > k.start)) kept.push(candidate);
  }
  kept.sort((a, b) => a.start - b.start);

  const urgent = kept.find((t) => t.category === "urgency");
  return kept.map((t, i) => ({
    ...t,
    id: `vague-${i + 1}`,
    term: text.slice(t.start, t.end),
    risk:
      t.category === "soft-date" && isHandover(text, t.start)
        ? HANDOVER
        : t.category === "soft-date" && urgent
        ? `Soft date conflicts with \u201c${text.slice(urgent.start, urgent.end)}\u201d. Risk: a rushed, unapproved launch.`
        : t.risk,
  }));
}

/** The short "why", without the delivery risk that follows it. */
export const vagueCause = (term: VagueTerm) => term.risk.split(" Risk:")[0];

const IMPACT: Record<VagueCategory, string> = {
  style: "Endless Revisions",
  scope: "Unbounded Effort",
  comparison: "Unbounded Effort",
  urgency: "Rushed Delivery",
  "soft-date": "No Launch Date",
  budget: "Blocks Quote",
};

/** "I'll send the photos next week" is about the photos, not about the launch. */
const HANDOVER = "Not a fixed date. Risk: the work waits for material nobody can plan around.";
const isHandover = (text: string, start: number) => {
  const clause = text.slice(nearStart(text, start), start);
  return /(?<![\p{L}])(?:send|share|provide|supply|upload|get you|give you)(?![\p{L}])/iu.test(clause) && !/(?<![\p{L}])(?:launch|live|ready|deliver|finish)/iu.test(clause);
};

/** What a vague term costs the freelancer, in two words. Urgency next to a soft date is a clash. */
export function impactOf({ category, risk }: VagueTerm, all: VagueTerm[]): string {
  if (risk === HANDOVER) return "Late Material";
  const clash = { urgency: "soft-date", "soft-date": "urgency" } as Partial<Record<VagueCategory, VagueCategory>>;
  return all.some((t) => t.category === clash[category]) ? "Deadline Clash" : IMPACT[category];
}
