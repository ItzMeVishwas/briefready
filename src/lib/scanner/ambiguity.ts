import type { VagueCategory, VagueTerm } from "../schema";
import { matchSpans, normalizeText } from "../gate/normalize";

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
      "modern", "contemporary", "clean", "fresh", "sleek", "nice", "cool", "elegant", "stylish", "classy",
      "beautiful", "attractive", "eye-catching", "premium", "professional(?:-looking)?", "minimal(?:ist)?",
      "unique", "engaging", "good-looking", "high[- ]quality",
    ],
  },
  {
    category: "style",
    risk: "No measure of ease is given. Risk: the client can reject finished work as \u201cnot easy enough\u201d.",
    patterns: ["user[- ]friendly", "easy to use", "easy-to-use", "intuitive", "seamless", "smooth"],
  },
  {
    category: "scope",
    risk: "Size is undefined. Risk: features get added later because \u201csimple\u201d never said what is left out.",
    patterns: [
      "simple", "basic", "standard", "flexible", `small(?! (?:[\\p{L}-]+ )?${ORGANISATION})`, "a few", "a couple of", "some kind of",
      "etc", "and so on", "and more", "something like",
    ],
  },
  {
    category: "urgency",
    risk: "Urgent, but no date. Risk: the client expects it sooner than you planned, and quality checks get cut.",
    patterns: [
      "as soon as possible", "asap+", "quick(?:ly)?", "fast+(?![- ]food)", "urgent(?:ly)?", "immediately",
      "right away", "in a hurry", "rush(?:ed)?", "soon(?:er|est)?",
    ],
  },
  {
    category: "soft-date",
    risk: "Not a fixed date. Risk: each side plans around a different launch day.",
    patterns: [
      `(?:(?:sometime|some time|around|maybe|probably|hopefully|early|late) )?(?:next|this) ${PERIOD}(?: if possible| hopefully| or so| maybe)?`,
      `(?:sometime|around|early|mid|late|by early|by late)[- ](?:in )?${MONTH}(?! \\d)`,
      `(?:maybe|probably|hopefully|around|roughly|approximately) (?:on |by )?(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?)`,
      "(?:early|mid|late|end of|start of|beginning of)[- ](?:the |this |next )?(?:spring|summer|autumn|winter|month|year)",
      "(?:in |within )?(?:a|the next) (?:few|couple of) (?:days|weeks|months)",
      "before (?:the |our |my |your )?(?:[\\p{L}-]+ ){1,2}(?:opens?|starts?|begins?|launch(?:es)?|season)",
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
      "cheap(?:ly)?", "affordable", "low[- ]cost", "budget[- ]friendly", "inexpensive",
      "(?:low|small|tight|limited|reasonable) (?:budget|price|cost)", "reasonabl[ey]",
      "budget(?: is|'s)?(?: (?:very|really|quite|pretty|super|so|a bit|kinda))? (?:tight|low|small|limited)",
    ],
  },
];

const COMPILED = LEXICON.map((entry) => ({
  ...entry,
  regex: new RegExp(`(?<![\\p{L}\\p{N}])(?:${entry.patterns.join("|")})(?![\\p{L}\\p{N}])`, "u"),
}));

/** "No rush" and "not urgent" say the opposite of urgent, so they are no reason to ask for a sooner date. */
const NOT_URGENT = /(?:\b(?:no|not|never|without)|n['\u2019]?t)\s+(?:(?:an?|any|in|need|to|really|super|very|that|so|too)\s+)*$/i;

/** Finds vague wording with exact offsets. When matches overlap, the longest phrase wins. */
export function scanAmbiguity(text: string): VagueTerm[] {
  const normalized = normalizeText(text);
  const found = COMPILED.flatMap(({ regex, category, risk }) =>
    matchSpans(normalized, regex)
      .filter(([start]) => category !== "urgency" || !NOT_URGENT.test(text.slice(0, start)))
      .map(([start, end]) => ({ start, end, category, risk })),
  ).sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);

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
      t.category === "soft-date" && urgent
        ? `Soft date conflicts with \u201c${text.slice(urgent.start, urgent.end)}\u201d. Risk: a rushed, unapproved launch.`
        : t.risk,
  }));
}

/** The short "why", without the delivery risk that follows it. */
export const vagueCause = (term: VagueTerm) => term.risk.split(" Risk:")[0];

const IMPACT: Record<VagueCategory, string> = {
  style: "Endless Revisions",
  scope: "Unbounded Effort",
  urgency: "Rushed Delivery",
  "soft-date": "No Launch Date",
  budget: "Blocks Quote",
};

/** What a vague term costs the freelancer, in two words. Urgency next to a soft date is a clash. */
export function impactOf({ category }: VagueTerm, all: VagueTerm[]): string {
  const clash = { urgency: "soft-date", "soft-date": "urgency" } as Partial<Record<VagueCategory, VagueCategory>>;
  return all.some((t) => t.category === clash[category]) ? "Deadline Clash" : IMPACT[category];
}
