const NAME = "(\\p{Lu}\\p{Ll}+(?:[ '\u2019-]\\p{Lu}\\p{Ll}+)?)(?!\\p{L})";
const lines = (...parts: string[]) => new RegExp(parts.join(""), "gmu");

const PATTERNS = [
  // "Hi Rohan,"
  lines("^\\s*(?:Hi|Hey|Hello|Dear|hi|hey|hello|dear) ", NAME, "\\s*[,!\\n]"),
  // "this is Priya from the salon", "My name is Tom"
  lines("\\b(?:[Tt]his is|[Mm]y name is|[Nn]ame's|I am|I['\u2019]m) ", NAME, "(?=\\s*(?:[,.!\\n]|$)| (?:from|here|and|at|of|with)\\b)"),
  // "Meera here, we need a logo"
  lines("(?:^|[.!?]\\s+)", NAME, " here\\b"),
  // "Thanks,\nAsha Rao"
  lines("\\b(?:[Tt]hanks|[Tt]hank you|[Rr]egards|[Cc]heers|[Bb]est|[Ss]incerely|[Yy]ours)[,.!]?\\s*[-\u2013\u2014]?\\s*", NAME, "\\s*\\.?\\s*$"),
];
/** A name alone on the last line, after a dash. Only the last line, because lists use dashes too. */
const DASHED = new RegExp(`(?:^|\\n)(?![-\u2013\u2014*]).*\\n+[-\u2013\u2014] ?${NAME}\\s*$`, "u");

const NOT_NAMES = new Set(
  ("team all there everyone everybody sir madam folks guys both again friend friends dear hi hey hello thanks thank regards best cheers " +
    "monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december " +
    "urgent important great good amazing perfect fine right correct just really very not the our your this that please sent looking " +
    "google instagram facebook whatsapp shopify webflow squarespace figma canva youtube linkedin").split(" "),
);
const LIMIT = 3;

/**
 * Names that look like a person's, for the user to hide with one click. It only suggests: hiding a word that is not a
 * name would blank it out of the review, so nothing is hidden until the user says so.
 */
export function suggestNames(text: string, hidden: string[]): string[] {
  const taken = new Set(hidden.map((n) => n.toLowerCase()));
  const found = [...PATTERNS.flatMap((p) => Array.from(text.matchAll(p), (m) => m[1])), DASHED.exec(text)?.[1]];
  const names = found.filter((name): name is string => Boolean(name) && name!.split(/[ '\u2019-]/).every((word) => !NOT_NAMES.has(word.toLowerCase())));
  return [...new Set(names)].filter((name) => !taken.has(name.toLowerCase())).slice(0, LIMIT);
}
