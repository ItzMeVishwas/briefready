import { z } from "zod";
import { itemText, NOT_INCLUDED, SAYS_NO } from "../composer/brief";
import { hider } from "../composer/proof-report";
import { DIMENSION_IDS, type DimensionId } from "../dimensions";
import { normalizeText } from "../gate/normalize";
import { labelFromQuote, verifySpan } from "../gate/verifier";
import { maskPII } from "../pii/masker";
import { spanSchema, type Span } from "../schema";
import { briefRows, checklistRows, effectiveItems, questionRows, type WorkspaceState } from "../workspace/state";

/** Longest link that chat and mail apps still pass on whole. */
export const SHARE_LIMIT = 16_000;
/** No real brief comes near this once it is unpacked. */
const UNPACKED_LIMIT = 200_000;
const VERSION = "1.";

const words = z.string().max(4_000);
const sharedSchema = z.strictObject({
  message: z.string().min(1).max(20_000),
  parts: z
    .array(
      z.strictObject({
        id: z.enum(DIMENSION_IDS),
        /** `at` is where the words are in the message. Null means the sender wrote the line. */
        lines: z.array(z.strictObject({ text: words, at: spanSchema.nullable() })).max(200),
      }),
    )
    .length(DIMENSION_IDS.length)
    .refine((parts) => parts.every((p, i) => p.id === DIMENSION_IDS[i])),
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

  return {
    message: hide(text),
    parts: DIMENSION_IDS.map((id) => {
      const row = rows.find((r) => r.id === id)!;
      if (row.unresolved) return { id, lines: [] };
      if (state.briefEdits[id] !== undefined) {
        return { id, lines: row.text.split("\n").filter((l) => l.trim()).map((l) => ({ text: hide(l.trim()), at: null })) };
      }
      return {
        id,
        lines: items
          .filter((i) => i.dimension === id && i.status === "Confirmed" && i.label)
          .map((i) => ({
            text: hide(itemText(i)),
            at: i.span && state.overrides[i.id]?.label === undefined ? ([move(i.span[0], false), move(i.span[1], true)] satisfies Span) : null,
          })),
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
  /** The sender wrote the line and does not claim otherwise. */
  | "sender";

export interface CheckedLine {
  text: string;
  at: Span | null;
  proof: Proof;
}
export interface CheckedBrief {
  parts: Array<{ id: DimensionId; lines: CheckedLine[] }>;
  /** Lines that name a place in the message, and how many of them hold up. */
  claimed: number;
  found: number;
}

const same = (a: string, b: string) => normalizeText(a).norm.trim() === normalizeText(b).norm.trim();

function prove(message: string, dimension: DimensionId, text: string, at: Span | null): Proof {
  if (!at) return "sender";
  if (at[1] > message.length || at[0] >= at[1]) return "not found";
  const prefixed = text.startsWith(NOT_INCLUDED);
  const claim = prefixed ? text.slice(NOT_INCLUDED.length) : text;
  if (!same(labelFromQuote(message.slice(...at)), labelFromQuote(claim))) return "not found";
  const { exclusionFlag } = verifySpan(message, dimension, at, []);
  if (prefixed) return exclusionFlag ? "found" : "not found";
  return exclusionFlag && !SAYS_NO.test(claim) ? "ruled out" : "found";
}

/** Looks every quote up again. What the link says about itself is never taken on trust. */
export function checkShared({ message, parts }: SharedBrief): CheckedBrief {
  const checked = parts.map(({ id, lines }) => ({ id, lines: lines.map(({ text, at }) => ({ text, at, proof: prove(message, id, text, at) })) }));
  const proofs = checked.flatMap((p) => p.lines).filter((l) => l.at);
  return { parts: checked, claimed: proofs.length, found: proofs.filter((l) => l.proof === "found").length };
}

/** Null when the brief is too long for a link, or the browser cannot compress. */
export async function packShared(brief: SharedBrief, limit = SHARE_LIMIT): Promise<string | null> {
  if (typeof CompressionStream === "undefined") return null;
  // "deflate" carries a checksum, so a link that was cut or changed on the way is noticed.
  const packed = new Blob([JSON.stringify(brief)]).stream().pipeThrough(new CompressionStream("deflate"));
  const bytes = new Uint8Array(await new Response(packed).arrayBuffer());
  const text = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""));
  const link = VERSION + text.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return link.length > limit ? null : link;
}

/** Null for anything that is not a brief this app packed. A link can come from anyone, so nothing about it is assumed. */
export async function openShared(fragment: string): Promise<SharedBrief | null> {
  const link = fragment.replace(/^#/, "");
  if (!link.startsWith(VERSION) || link.length > SHARE_LIMIT) return null;
  try {
    const bytes = Uint8Array.from(atob(link.slice(VERSION.length).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const chunks: BlobPart[] = [];
    for (let size = 0; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > UNPACKED_LIMIT) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return sharedSchema.parse(JSON.parse(await new Blob(chunks).text()));
  } catch {
    return null;
  }
}
