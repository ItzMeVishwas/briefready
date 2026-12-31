import { tokensOf } from "./words";

/** One statement of a brief, without the marks it was written with. */
export interface Claim {
  /** The heading it stands under. */
  section: string | null;
  /** What it says it is about, such as "Timeline". */
  label: string | null;
  text: string;
  /** A cross stands in front of it, so the brief leaves it out. */
  crossed?: true;
}

/** A brief that comes out of a chat has talk around it, which claims nothing. */
const TALK = /^(?:(?:hello|hi|hey|thanks|thank you)(?![\p{L}-]| (?:page|screen|message|email|note)s?(?![\p{L}]))|(?:how|what) (?:can|would|do|should) (?:i|you)(?![\p{L}])|sure|certainly|absolutely|of course|great|happy to|here(?:['\u2019]s| is| are)\b|let me know|feel free|would you like|do you want|i(?:['\u2019]ve| have|['\u2019]d| hope| can)\b|please (?:let me|review)|if you(?:['\u2019]d| would| want| need))/iu;
/** Says that something is left out. */
export const OUT = /\b(?:out[- ]of[- ]scope|not (?:be )?(?:included|needed|required|part of)|exclu(?:ded|sions?)|leave out|left out)\b/i;
const RULE = /^[\s|:=_*~\-\u2013\u2014]+$/;
const MARKER = /^(?:[-*+\u2022\u25aa\u25e6\u2013]|\(?\d{1,2}[.)]|\(?[a-z][.)])\s+(?:\[[ x]\]\s+)?/i;
/** Emoji and other marks in front of the first word. */
const FRONT = /^[^\p{L}\p{N}$\u20ac\u00a3\u20b9"\u201c'\u2018[(]+/u;

/** The names parts of a brief usually have. A heading made of these only claims nothing by itself. */
const TITLES = new Set(
  "acceptance additional approval approver area asset assumption audience background budget communication completion constraint content copy cost criterion critical date deadline definition deliverable dependency description design detail done duration estimate exclusion feature final format functional functionality general goal in item key launch limit limitation main material measure milestone name next note objective open out overview page payment phase platform point preference price pricing primary purpose question request requested resource responsibility responsible review revision risk role schedule scope section sign-off sign off specification stakeholder start step style success suggested summary target team technical technology term timeframe timeline timing title tone type visual work website site day number total".split(" "),
);

const strip = (line: string) => line.replace(/\*\*|__|`/g, "").replace(/(^|\s)\*(?=\S)|(?<=\S)\*(?=\s|$|[.,:;])/g, "$1").trim();
const CROSS = /^\s*(?:(?:[-*+\u2022]|\d{1,2}[.)])\s+)?[\u274c\u2717\u2718\u2716\u{1f6ab}\u26d4]/u;
const titled = (text: string) => {
  const words = tokensOf(text);
  return words.length > 0 && words.every(({ small, key }) => small || TITLES.has(key));
};

export function claimsIn(draft: string): Claim[] {
  const raw = draft.split(/\r?\n/);
  const rows = raw.map((row) => row.trim());
  const depth = (i: number) => raw[i].replace(/\t/g, "    ").search(/\S/);
  /** A point with points further in below it. */
  const opens = (i: number) => {
    const below = rows.findIndex((row, j) => j > i && row !== "");
    return MARKER.test(rows[i]) && below > 0 && MARKER.test(rows[below]) && depth(below) > depth(i);
  };
  /** The points that are open as headings, and what they stand under themselves. */
  const above: Array<{ depth: number; section: string | null }> = [];
  const claims: Claim[] = [];
  let section: string | null = null;
  rows.forEach((row, i) => {
    if (!row || RULE.test(row) || row.startsWith("```")) return;
    while (above.length > 0 && depth(i) <= above.at(-1)!.depth) section = above.pop()!.section;
    if (row.startsWith("|")) {
      const cells = row.split("|").map((cell) => strip(cell)).filter(Boolean);
      // The row above the line of dashes names the columns.
      if (cells.length === 0 || (rows[i + 1]?.startsWith("|") && RULE.test(rows[i + 1]))) return;
      const [label, ...rest] = cells;
      if (rest.length > 0 && titled(label)) claims.push({ section, label, text: rest.join(", ") });
      else claims.push({ section, label: null, text: cells.join(", ") });
      return;
    }
    const heading = /^#{1,6}\s+/.test(row) || /^(?:\d{1,2}[.)]\s+)?(\*\*|__)[^*]+\1:?$/.test(row);
    const plain = strip(row.replace(/^#{1,6}\s+/, "").replace(MARKER, "")).replace(FRONT, "").replace(MARKER, "").trim();
    if (!plain || TALK.test(plain)) return;
    const bare = plain.replace(/:$/, "");
    const crossed = CROSS.test(row) ? { crossed: true as const } : {};
    if (opens(i) && titled(bare)) {
      above.push({ depth: depth(i), section });
      section = bare;
      return;
    }
    if ((heading || plain.endsWith(":") || !MARKER.test(row)) && titled(bare)) {
      section = bare;
      return;
    }
    // A list of what is left out is over when text follows it after an empty line.
    if (section && OUT.test(section) && !heading && !MARKER.test(row) && rows[i - 1] === "" && MARKER.test(rows.slice(0, i).findLast((before) => before !== "") ?? "")) section = null;
    const [, name, rest] = plain.match(/^([^:]{2,40}):\s+(.+)$/) ?? [];
    const label = name && titled(name) ? name : null;
    const text = label ? rest : bare;
    for (const sentence of heading ? [text] : text.split(/(?<=[.!?])\s+(?=["\u201c(]?[\p{Lu}\p{N}])/u)) {
      if (!TALK.test(sentence)) claims.push({ section, label, text: sentence, ...crossed });
    }
    // A heading may be a claim as well: nobody asked for the "Online payments" it opens.
    if (heading || plain.endsWith(":")) section = bare;
  });
  return claims;
}
