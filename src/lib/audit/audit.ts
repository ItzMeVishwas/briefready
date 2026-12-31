import { SAYS_NO } from "../composer/brief";
import { createNegationGuard } from "../gate/negation";
import { createGate } from "../gate/verifier";
import { maskPII, unmaskText } from "../pii/masker";
import { scanAmbiguity } from "../scanner/ambiguity";
import type { Span } from "../schema";
import { claimsIn, OUT, type Claim } from "./claims";
import { clash, figuresIn, tokensOf, type Token } from "./words";

/**
 * Holds a brief that some other AI wrote against the client's message, word by word. It compares words and never
 * judges whether two of them mean the same. What it finds goes through the same gate as our own model's answers, so a
 * word the client refused is not taken for one the client asked for. Nothing here calls a model or leaves the browser.
 */

export type AuditVerdict =
  /** The client wrote this, in these words. */
  | "found"
  /** Every word is the client's, and they stand in several places of the message. */
  | "scattered"
  /** The client's words, too vague or undecided to plan with. */
  | "vague"
  /** Some of the words are the client's, and some are not. */
  | "partly"
  /** None of the words are, or the line rules out what the client never ruled out. */
  | "none"
  /** The client said no to this. */
  | "refused"
  /** The line itself says that it is not known. */
  | "open";
export const AUDIT_VERDICTS = ["refused", "none", "partly", "vague", "scattered", "found", "open"] as const satisfies readonly AuditVerdict[];

export interface AuditPart {
  text: string;
  /** Where the words are in the message. Null where they are not, or where they are too common to look for. */
  at: Span | null;
  added: boolean;
  /** The client said no to exactly these words. */
  refused: boolean;
}
export interface AuditLine extends Claim {
  id: number;
  verdict: AuditVerdict;
  /** The line in pieces. Joined together they give it back. */
  parts: AuditPart[];
  /** The words that are not in the message, neighbours together. */
  missing: string[];
  /** What the client ruled out, in the client's own words. */
  refused: string | null;
  /** The line leaves something out that the client never ruled out. */
  denied: boolean;
  /** Why the client's own words are not settled. */
  reason: string | null;
  /** It gives an amount, a date or a count that the client never gave. */
  figured: boolean;
}
export interface Audit {
  lines: AuditLine[];
  counts: Record<AuditVerdict, number>;
  /** Amounts, dates and counts that are not in the message. */
  figures: string[];
  /** How many lines were too many to check. */
  left: number;
}

/** More lines than this are not a brief. */
export const MOST_AUDITED = 120;

const OPEN = /\b(?:to be (?:confirmed|determined|decided|agreed|defined|discussed)|tb[acd]|not (?:yet )?(?:specified|provided|mentioned|stated|given|known|decided|confirmed)|unknown|unspecified)\b/i;
const NO = /\b(?:no|not|without|never|don['\u2019]?t|excludes?|excluding|skips?|avoids?)\b/i;
/** After a comma, these start something new: "No blog please, budget is 40,000". "No blog, online shop or forum" goes on. */
const NEW_CLAUSE = /(?:[,:(]|\s-|[\u2013\u2014])(?=[^,:(\u2013\u2014]*$)[^,]*\b(?:is|are|was|be|we|i|it|need|needs|want|wants|have|has|will|would|can|could|should|must|let['\u2019]?s|make|add|use|keep|just|only)\b|\bbut\b/i;
const BESIDE_NO = "Your client wrote this right after a \u201cno\u201d. Ask which of the two it is.";
/** A sentence of the message ends here, so the words before and after do not belong together. */
const ENDS = /[.!?\n;]/;

interface Run {
  /** The first and last word in the line, and where the client wrote them. */
  first: number;
  last: number;
  at: Span;
  state: "sure" | "vague" | "refused" | "blocked";
  reason: string | null;
}

export function auditBrief(message: string, draft: string, { names = [] }: { names?: string[] } = {}): Audit {
  const readable = unmaskText(draft, maskPII(message, names).replacements);
  const claims = claimsIn(readable);
  const read = reader(message);
  const checked = claims.slice(0, MOST_AUDITED).map(read).filter((result) => result !== null);
  const lines = checked.map(({ line }, id): AuditLine => ({ ...line, id }));
  const counts = Object.fromEntries(AUDIT_VERDICTS.map((v) => [v, lines.filter((l) => l.verdict === v).length])) as Audit["counts"];
  const seen = new Set<string>();
  const figures = checked.flatMap((result) => result.figures).filter((f) => !seen.has(f.toLowerCase()) && seen.add(f.toLowerCase()));
  return { lines, counts, figures, left: Math.max(0, claims.length - MOST_AUDITED) };
}

/** With the letters and digits stuck to it: the client wrote "25000rs", and half a word is no quote. */
const whole = (text: string, [start, end]: Span): Span => {
  const before = text.slice(0, start).match(/[\p{L}\p{N}]+$/u)?.[0].length ?? 0;
  return [start - before, end + (text.slice(end).match(/^[\p{L}\p{N}]+/u)?.[0].length ?? 0)];
};

/** Reads lines against one message, which is prepared only once. */
function reader(message: string) {
  const written = tokensOf(message);
  const places = new Map<string, number[]>();
  written.forEach(({ key, small }, i) => {
    if (!small) places.set(key, [...(places.get(key) ?? []), i]);
  });
  const gate = createGate(message, scanAmbiguity(message));
  const guard = createNegationGuard(message);
  /** The gate asks about everything near a "no". Here a line would be called refused, so the "no" has to be about these words. */
  const isBesideNo = (span: Span) => {
    const no = guard.trigger(span);
    return no?.where === "before" && NEW_CLAUSE.test(message.slice(no.cue[1], span[0]));
  };
  const known = new Map<string, Pick<Run, "at" | "state" | "reason">>();
  const judge = (span: Span) => {
    const quote = message.slice(...span);
    const before = known.get(quote);
    if (before) return before;
    const [item] = gate.verify([{ dimension: "deliverables", claim: quote, status: "Confirmed", sourceQuote: quote }]).items;
    const beside = item.span !== null && item.exclusionFlag && isBesideNo(item.span);
    const state: Run["state"] = !item.span ? "blocked" : item.exclusionFlag && !beside ? "refused" : item.status === "Confirmed" ? "sure" : "vague";
    const result = { at: item.span ?? span, state, reason: beside ? BESIDE_NO : state === "vague" ? item.reason : null };
    known.set(quote, result);
    return result;
  };

  /** The next word that counts. Null at the end, or where the two sides stop saying the same. */
  const onwards = (words: Token[], from: number, source?: string): { at: number; no: boolean } | null => {
    let no = false;
    for (let i = from + 1; i < words.length; i++) {
      if (source && ENDS.test(source.slice(words[i - 1].end, words[i].start))) return null;
      if (!words[i].small) return { at: i, no };
      no ||= NO.test(words[i].text);
    }
    return null;
  };
  const longest = (words: Token[], first: number, line: string): Run | null => {
    let best: { last: number; from: number; to: number; length: number } | null = null;
    for (const from of places.get(words[first].key) ?? []) {
      if (clash(words[first], written[from])) continue;
      let [last, to, length] = [first, from, 1];
      for (;;) {
        const here = onwards(words, last);
        const there = here && onwards(written, to, message);
        if (!here || !there || here.no !== there.no || words[here.at].key !== written[there.at].key || clash(words[here.at], written[there.at])) break;
        [last, to, length] = [here.at, there.at, length + 1];
      }
      if (!best || length > best.length) best = { last, from, to, length };
    }
    if (!best) return null;
    const found = { first, last: best.last, ...judge(whole(message, [written[best.from].start, written[best.to].end])) };
    // "No online ordering" says nothing about "Online payments". There the client's word goes on to something else.
    const goesOn = (all: Token[], i: number, source: string) => i + 1 < all.length && !all[i + 1].small && /^\s+$/.test(source.slice(all[i].end, all[i + 1].start));
    // Where the line repeats the "no" as well, it says what the client says.
    const cue = found.state === "refused" ? guard.trigger(found.at)?.cue : undefined;
    if (cue && cue[0] >= found.at[0] && cue[1] <= found.at[1]) return { ...found, state: "sure" };
    const isHalf = found.state === "refused" && goesOn(words, best.last, line) && goesOn(written, best.to, message);
    return isHalf ? { ...found, state: "sure" } : found;
  };

  return (claim: Claim): { line: Omit<AuditLine, "id">; figures: string[] } | null => {
    const { text, section, label } = claim;
    // "Not needed" and "out of scope" say what the line does. They are not something the client had to write.
    const says = OUT.exec(text);
    const words = tokensOf(text).map((word) => says && word.start >= says.index && word.end <= says.index + says[0].length ? { ...word, small: true } : word);
    if (words.every((w) => w.small)) {
      return OPEN.test(text) ? { line: { ...claim, verdict: "open", parts: [{ text, at: null, added: false, refused: false }], missing: [], refused: null, denied: false, reason: null, figured: false }, figures: [] } : null;
    }
    let runs: Run[] = [];
    const added: number[] = [];
    for (let i = 0; i < words.length; i++) {
      if (words[i].small) continue;
      const run = longest(words, i, text);
      if (run && run.state !== "blocked") {
        runs.push(run);
        i = run.last;
      } else added.push(i);
    }

    // A number the client never gave takes what it counts with it: "4 weeks" is made up, though the client wrote "next week".
    const figures = figuresIn(text, words, new Set(added));
    for (const [first, last] of figures) {
      runs = runs.filter((run) => {
        if (run.first < first || run.last > last) return true;
        for (let i = run.first; i <= run.last; i++) if (!words[i].small) added.push(i);
        return false;
      });
    }

    const leavesOut = SAYS_NO.test(text) || OUT.test(text) || [section, label].some((name) => name !== null && OUT.test(name)) || claim.crossed === true;
    // A line that is copied from the message brings the client's own "no" with it.
    const copied = text.replace(/[\s.!?,;:]+$/, "");
    const stands = message.indexOf(copied);
    const bringsNo = (run: Run) => {
      const cue = stands < 0 ? undefined : guard.trigger(run.at)?.cue;
      return cue !== undefined && cue[0] >= stands && cue[1] <= stands + copied.length;
    };
    const agrees = (run: Run) => leavesOut || bringsNo(run) || NO.test(text.slice(0, words[run.first].start));
    const against = runs.find((r) => r.state === "refused" && !agrees(r)) ?? null;
    const denied = !against && leavesOut && added.length === 0 && !(stands >= 0 && (SAYS_NO.test(text) || NO.test(text))) && !runs.some((r) => r.state === "refused");
    const shaky = runs.find((r) => r.state === "vague");
    const verdict: AuditVerdict =
      OPEN.test(text) ? "open"
      : against ? "refused"
      : runs.length === 0 || denied ? "none"
      : added.length > 0 ? "partly"
      : runs.every((r) => r.state === "refused") ? "found"
      : runs.length > 1 ? "scattered"
      : shaky ? "vague"
      : "found";

    const parts: AuditPart[] = [];
    const put = (from: number, to: number, run: Run | null, isAdded: boolean) => {
      if (to > from) parts.push({ text: text.slice(from, to), at: run?.at ?? null, added: isAdded, refused: run?.state === "refused" });
    };
    const missing: string[] = [];
    let end = 0;
    for (let i = 0; i < words.length; i++) {
      const run = runs.find((r) => r.first === i);
      let last = i;
      if (run) last = run.last;
      else if (added.includes(i)) {
        // Neighbours are one phrase, with the small words between them.
        for (let next = i + 1; next < words.length && (added.includes(next) || words[next].small); next++) {
          if (/[.!?;:\n]/.test(text.slice(words[next - 1].end, words[next].start))) break;
          if (added.includes(next)) last = next;
        }
        missing.push(text.slice(words[i].start, words[last].end));
      } else continue;
      put(end, words[i].start, null, false);
      put(words[i].start, words[last].end, run ?? null, !run);
      end = words[last].end;
      i = last;
    }
    put(end, text.length, null, false);

    return {
      line: {
        ...claim, verdict, parts, denied,
        missing: verdict === "open" ? [] : missing,
        refused: against && message.slice(...against.at),
        reason: verdict === "vague" ? shaky!.reason : null,
        figured: figures.length > 0,
      },
      figures: verdict === "open" ? [] : figures.map(([first, last]) => text.slice(words[first].start, words[last].end)),
    };
  };
}

export const AUDIT_WORDS: Record<AuditVerdict, string> = {
  found: "In the message",
  scattered: "The client\u2019s words, put together",
  vague: "Still unclear",
  partly: "Adds to it",
  none: "Not in the message",
  refused: "Your client said no",
  open: "Left open",
};

/** The line leaves out what the client leaves out. */
export const bothRefuse = ({ verdict, parts }: Pick<AuditLine, "verdict" | "parts">) => verdict === "found" && parts.some((part) => part.refused);

/** What the check has to say about a line, in one sentence. */
export function auditNote({ verdict, parts, missing, refused, denied, reason }: Pick<AuditLine, "verdict" | "parts" | "missing" | "refused" | "denied" | "reason">): string {
  switch (verdict) {
    case "found": return bothRefuse({ verdict, parts }) ? "Your client rules this out as well." : "The client wrote these words.";
    case "scattered": return "The words are the client\u2019s, but they stand in different places of the message.";
    case "vague": return reason ?? "The client wrote this, and it is not specific enough to plan with.";
    case "partly": return `Not in the message: ${missing.join("; ")}`;
    case "none": return denied ? "The client never ruled this out." : "None of this is in the message.";
    case "refused": return `The client rules out \u201c${refused}\u201d.`;
    case "open": return "It says itself that this is not known.";
  }
}

/** The result as plain text, to paste under the other AI's brief. */
export function auditText({ lines, figures }: Pick<Audit, "lines" | "figures">): string {
  return [
    "Checked word for word against the client\u2019s message with BriefReady. It compares words, not what they mean.",
    ...(figures.length > 0 ? [`Figures the client never gave: ${figures.join(", ")}`] : []),
    ...lines.map((line) => `${line.label ? `${line.label}: ` : ""}${line.text}\n  ${auditNote(line)}`),
  ].join("\n\n");
}
