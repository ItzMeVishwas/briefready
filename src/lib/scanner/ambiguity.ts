import type { VagueCategory, VagueTerm } from "../schema";
import { matchSpans, normalizeText } from "../gate/normalize";

interface Entry {
  category: VagueCategory;
  risk: string;
  patterns: string[];
}

const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";
const PERIOD = "(?:week|month|quarter|year)";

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
      "simple", "basic", "standard", "flexible", "small", "a few", "a couple of", "some kind of",
      "etc", "and so on", "and more", "something like",
    ],
  },
  {
    category: "urgency",
    risk: "Urgent, but no date. Risk: the client expects it sooner than you planned, and quality checks get cut.",
    patterns: [
      "as soon as possible", "asap", "quick(?:ly)?", "fast(?![- ]food)", "urgent(?:ly)?", "immediately",
      "right away", "in a hurry", "rush(?:ed)?", "soon(?:er|est)?",
    ],
  },
  {
    category: "soft-date",
    risk: "Not a fixed date. Risk: each side plans around a different launch day.",
    patterns: [
      `(?:(?:sometime|some time|around|maybe|probably|hopefully|early|late) )?(?:next|this) ${PERIOD}(?: if possible| hopefully| or so| maybe)?`,
      `(?:sometime|around|early|mid|late|by early|by late)[- ](?:in )?${MONTH}(?! \\d)`,
      "(?:in |within )?(?:a|the next) (?:few|couple of) (?:days|weeks|months)",
      "before (?:the |our |my |your )?(?:[\\p{L}-]+ ){1,2}(?:opens?|starts?|begins?|launch(?:es)?|season)",
      "(?:if|when|whenever) possible", "sometime", "at some point", "eventually", "whenever",
    ],
  },
  {
    category: "budget",
    risk: "No figure behind it. Risk: the quote lands far from what the client had in mind.",
    patterns: [
      "cheap(?:ly)?", "affordable", "low[- ]cost", "budget[- ]friendly", "inexpensive",
      "(?:low|small|tight|limited|reasonable) (?:budget|price|cost)", "reasonabl[ey]",
    ],
  },
];

const COMPILED = LEXICON.map((entry) => ({
  ...entry,
  regex: new RegExp(`(?<![\\p{L}\\p{N}])(?:${entry.patterns.join("|")})(?![\\p{L}\\p{N}])`, "u"),
}));

/** Finds vague wording with exact offsets. When matches overlap, the longest phrase wins. */
export function scanAmbiguity(text: string): VagueTerm[] {
  const normalized = normalizeText(text);
  const found = COMPILED.flatMap(({ regex, category, risk }) =>
    matchSpans(normalized, regex).map(([start, end]) => ({ start, end, category, risk })),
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
