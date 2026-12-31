import { z } from "../zod";
import { itemText, ruledOutBy, SAYS_NO, STAYS } from "../composer/brief";
import { hider } from "../composer/proof-report";
import { DIMENSION_IDS, type DimensionId } from "../dimensions";
import { isLeftAlone } from "../gate/negation";
import { normalizeText } from "../gate/normalize";
import { createGate, cutsWord, findQuoteSpans, labelFromQuote, type Gate } from "../gate/verifier";
import { maskPII } from "../pii/masker";
import { spanSchema, type Span } from "../schema";
import { scopeClarity } from "../workspace/clarity";
import { briefRows, checklistRows, effectiveItems, questionRows, type WorkspaceState } from "../workspace/state";
import { pack, unpack } from "./pack";

export { LINK_LIMIT as SHARE_LIMIT } from "./pack";
const VERSION = "1.";

const words = z.string().max(4_000);
/** Lines that name a place in the message. No real brief has nearly as many, and each one is looked up again. */
const MOST_LINES = 400;
const sharedSchema = z.strictObject({
  message: z.string().min(1).max(20_000),
  parts: z
    .array(
      z.strictObject({
        id: z.enum(DIMENSION_IDS),
        /**
         * `at` is where the words are in the message. Null means they came later: from the client, in answer to `to`,
         * or else from the sender.
         */
        lines: z.array(z.strictObject({ text: words, at: spanSchema.nullable(), to: words.optional() })).max(200),
        /** Something in this part is still to be decided, though it has lines already. */
        open: z.literal(true).optional(),
      }),
    )
    .length(DIMENSION_IDS.length)
    .refine((parts) => parts.every((p, i) => p.id === DIMENSION_IDS[i]))
    .refine((parts) => parts.flatMap((p) => p.lines).filter((l) => l.at).length <= MOST_LINES),
  checklist: z.array(words).max(300),
  questions: z.array(words).max(200),
});
export type SharedBrief = z.infer<typeof sharedSchema>;

/** The brief as someone else may see it: no telemetry, no history, and no personal details while PII Guard is on. */
export function sharedBrief(state: WorkspaceState): SharedBrief | null {
  if (!state.reviewed) return null;
  const { text } = state.reviewed;
  const hide = hider(state);
  const details = state.piiOn ? maskPII(text, state.names).replacements.map((r) => ({ ...r, shown: hide(r.value).length })) : [];
  /** Where a place in the message ends up once the details before it are hidden. */
  const move = (place: number, atEnd: boolean) =>
    details.reduce((at, { start, end, shown }) => {
      if (place >= end) return at + shown - (end - start);
      return place > start ? at + (atEnd ? shown : 0) - (place - start) : at;
    }, place);
  const items = effectiveItems(state);
  const rows = briefRows(state);
  const gate = createGate(text, []);
  const unsettled = new Set(scopeClarity(state).parts.flatMap((p) => (p.state === "unclear" ? [p.id] : [])));

  return {
    message: hide(text),
    parts: DIMENSION_IDS.map((id) => {
      const row = rows.find((r) => r.id === id)!;
      if (row.unresolved) return { id, lines: [] };
      if (state.briefEdits[id] !== undefined) {
        // A line of an edited part can still be the client's own words, and then the link says where they are.
        const placeOf = (line: string) =>
          row.own.includes(line) ? undefined : findQuoteSpans(text, ruledOutBy(line) ?? line).find((at) => prove(text, gate, id, { text: line.trim(), at }) === "found");
        return {
          id,
          lines: row.text.split("\n").filter((l) => l.trim()).map((l) => {
            const at = placeOf(l);
            return { text: hide(l.trim()), at: at ? ([move(at[0], false), move(at[1], true)] satisfies Span) : null };
          }),
        };
      }
      return {
        id,
        ...(unsettled.has(id) && { open: true as const }),
        lines: items
          .filter((i) => i.dimension === id && i.status === "Confirmed" && i.label)
          .map((i) => {
            // Words the message seemed to rule out, and the client then asked for: the answer is the proof, not the quote.
            const later = i.answer && !i.byUser && (!i.span || (i.answer.choice === "in" && gate.verifySpan(id, i.span).exclusionFlag));
            const quoted = i.span && !later && state.overrides[i.id]?.label === undefined;
            return {
              text: hide(itemText(i)),
              at: quoted ? ([move(i.span![0], false), move(i.span![1], true)] satisfies Span) : null,
              ...(later && { to: hide(i.answer!.question) }),
            };
          }),
      };
    }),
    checklist: checklistRows(state).map((c) => hide(c.text)),
    questions: questionRows(state).filter((q) => q.included).map((q) => hide(q.text)),
  };
}

export type Proof =
  /** The words are in the message, at the place the brief names. */
  | "found"
  /** They are there, next to wording that rules them out, and the line does not say so. */
  | "ruled out"
  | "not found"
  /** The client said it later, in answer to a question. The link shows it as the sender received it. */
  | "answer"
  /** The sender wrote the line and does not claim otherwise. */
  | "sender";

export interface CheckedLine {
  text: string;
  at: Span | null;
  /** The question an answer belongs to. */
  to?: string;
  proof: Proof;
}
export interface CheckedBrief {
  parts: Array<{ id: DimensionId; lines: CheckedLine[] }>;
  /** Parts with something in them and nothing left to decide, counted as the workspace counts them. */
  settled: number;
  checklist: Array<{ text: string; proof: Exclude<Proof, "not found"> }>;
  /** Lines that name a place in the message, and how many of them hold up. */
  claimed: number;
  found: number;
}

const same = (a: string, b: string) => normalizeText(a).norm.trim() === normalizeText(b).norm.trim();

function prove(message: string, gate: Gate, dimension: DimensionId, { text, at, to }: SharedBrief["parts"][number]["lines"][number]): Proof {
  if (!at) return to ? "answer" : "sender";
  if (at[1] > message.length || at[0] >= at[1] || cutsWord(message, at)) return "not found";
  const ruledOut = ruledOutBy(text);
  const claim = ruledOut ?? text;
  if (!same(labelFromQuote(message.slice(...at)), labelFromQuote(claim))) return "not found";
  const { exclusionFlag } = gate.verifySpan(dimension, at);
  if (text.startsWith(STAYS)) return isLeftAlone(message, at) ? "found" : "not found";
  if (ruledOut !== null) return exclusionFlag ? "found" : "not found";
  return exclusionFlag && !SAYS_NO.test(claim) ? "ruled out" : "found";
}

/** Looks every quote up again. What the link says about itself is never taken on trust. */
/** A line of the checklist names no place, so its words are looked for: in the lines above it, then in the whole message. */
function proveTask(message: string, gate: Gate, proven: CheckedLine[], text: string): Exclude<Proof, "not found"> {
  const line = proven.find((l) => same(l.text, text));
  if (line) return line.proof === "answer" ? "answer" : "found";
  const spans = findQuoteSpans(message, text);
  if (spans.length === 0) return "sender";
  return SAYS_NO.test(text) || spans.some((span) => !gate.verifySpan("features", span).exclusionFlag) ? "found" : "ruled out";
}

export function checkShared({ message, parts, checklist }: SharedBrief): CheckedBrief {
  const gate = createGate(message, []);
  const checked = parts.map(({ id, lines }) => ({ id, lines: lines.map((line) => ({ ...line, proof: prove(message, gate, id, line) })) }));
  const all = checked.flatMap((p) => p.lines);
  const proofs = all.filter((l) => l.at);
  const proven = all.filter((l) => l.proof === "found" || l.proof === "answer");
  return {
    parts: checked,
    settled: parts.filter((p) => p.lines.length > 0 && !p.open).length,
    checklist: checklist.map((text) => ({ text, proof: proveTask(message, gate, proven, text) })),
    claimed: proofs.length,
    found: proofs.filter((l) => l.proof === "found").length,
  };
}

/** Null when the brief is too long for a link, or the browser cannot compress. */
export const packShared = (brief: SharedBrief, limit?: number): Promise<string | null> => pack(brief, VERSION, limit);

/** Null for anything that is not a brief this app packed. */
export const openShared = async (fragment: string): Promise<SharedBrief | null> => sharedSchema.safeParse(await unpack(fragment, VERSION)).data ?? null;
