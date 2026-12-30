import { DIMENSIONS, type DimensionId } from "../dimensions";
import { maskPII, type Replacement } from "../pii/masker";
import { scopeClarity, type ClarityState } from "./clarity";
import type { FirstLook } from "./first-look";
import { briefRows, effectiveItems, type WorkspaceState } from "./state";

/** One bar of the glass brief. */
export interface GlassPart {
  id: DimensionId;
  label: string;
  /** Null before anything was read. */
  state: ClarityState | null;
  /** The words in the glass. Null leaves it to say "To be confirmed", or nothing before anything was read. */
  line: string | null;
  /** The words are settled, even if the part has something left to decide. */
  sure: boolean;
}

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, "; ").replace(/\s+/g, " ").trim();

/** Nobody can hover a picture to reveal a hidden detail, so it shows the same tokens the AI gets. */
function hide(line: string, names: string[], known: Replacement[]): string {
  const marked = known.reduce((text, { value, token }) => text.replaceAll(value, token), line);
  return maskPII(marked, names).masked;
}

/** What the brief says about each part right now. An open part shows the client's own words that leave it open. */
export function glassParts(state: WorkspaceState): GlassPart[] {
  const rows = briefRows(state);
  const items = effectiveItems(state);
  const known = state.piiOn && state.reviewed ? maskPII(state.reviewed.text, state.names).replacements : [];
  return scopeClarity(state).parts.map(({ id, label, state: part }) => {
    const row = rows.find((r) => r.id === id)!;
    const open = items.filter((i) => i.dimension === id && i.status === "Unclear" && i.sourceQuote).map((i) => i.sourceQuote);
    const line = oneLine(row.unresolved ? [...new Set(open)].join("; ") : row.text);
    return { id, label, state: part, sure: !row.unresolved, line: line ? (state.piiOn ? hide(line, state.names, known) : line) : null };
  });
}

/** The same bars while a message is still in the box, from what the built-in rules read in it. */
export function firstParts(look: FirstLook | null, names: string[]): GlassPart[] {
  return DIMENSIONS.map(({ id, label }, i) => {
    const part = look?.parts[i];
    if (!part) return { id, label, state: null, line: null, sure: false };
    const wanted = part.quotes.filter((q) => !q.excluded).map((q) => q.text);
    const not = part.quotes.filter((q) => q.excluded).map((q) => q.text);
    const line = [...wanted, ...(not.length ? [`Leave out: ${not.join(", ")}`] : [])].join("; ");
    return { id, label, state: part.status === "Confirmed" ? "confirmed" : part.status === "Unclear" ? "unclear" : "missing", sure: part.status === "Confirmed", line: line ? maskPII(line, names).masked : null };
  });
}
