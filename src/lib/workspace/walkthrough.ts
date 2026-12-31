import { saysNo, type Question } from "../composer/questions";
import { DIMENSIONS, type DimensionId } from "../dimensions";
import { NOT_YET } from "../gate/verifier";
import type { Span } from "../schema";
import { foundItems, questionFor, type Action, type WorkspaceState } from "./state";

export interface OpenPoint {
  /** The review item it is about. */
  id: string;
  dimension: DimensionId;
  part: string;
  kind: "unclear" | "exclusion" | "missing";
  quote: string | null;
  span: Span | null;
  why: string;
  /** The client says they do not have it. */
  lacking: boolean;
  /** The client wants it kept as it is. */
  stays: boolean;
  /** What the client would be asked, or null when there is nothing to ask. */
  question: Question | null;
  decision: "open" | "asked" | "settled";
}

/**
 * Everything the gate could not confirm, in the order of the review. A point stays on the list once it is decided,
 * so the user can see how far they have come and go back to change an answer.
 */
export function openPoints(state: WorkspaceState): OpenPoint[] {
  if (!state.reviewed) return [];
  const { vagueTerms } = state.reviewed.response;
  const found = foundItems(state);
  return DIMENSIONS.flatMap(({ id: dimension, label: part }) => {
    const own = found.filter((i) => i.dimension === dimension);
    const unclear = own.filter((i) => i.status === "Unclear");
    const nothing = own.every((i) => i.status === "Missing");
    return (nothing ? own.slice(0, 1) : unclear).map((item): OpenPoint => {
      const { id, span, blockedClaim } = item;
      const quote = item.sourceQuote ?? item.answer?.text ?? null;
      const vague = span && vagueTerms.find((t) => span[0] < t.end && span[1] > t.start);
      const settled = state.overrides[id] ? state.overrides[id].status !== "Unclear" : state.briefEdits[dimension] !== undefined;
      return {
        id, dimension, part, quote, span,
        kind: nothing ? "missing" : item.exclusionFlag ? "exclusion" : "unclear",
        why: blockedClaim
          ? `The AI claimed \u201c${blockedClaim}\u201d. The message does not say that.`
          : item.exclusionFlag ? item.reason! : (vague?.risk ?? item.reason ?? "Mentioned, but not specific enough to build from."),
        lacking: item.reason === NOT_YET,
        stays: item.stays === true,
        question: questionFor({ ...state, overrides: {} }, id),
        decision: settled ? "settled" : state.asked.includes(id) ? "asked" : "open",
      };
    });
  });
}

export interface Choice {
  id: "ask" | "write" | "take" | "out" | "in" | "drop";
  label: string;
  means: string;
  /** Null when the user has to write something first. */
  action: Action | null;
}

/** Some words are neither in nor out: "last year they were a nightmare", or work that somebody else does. */
export const neither = ({ id, kind, stays }: OpenPoint): Choice[] =>
  kind === "exclusion" && !stays ? [{ id: "drop", label: "Neither, leave it off the brief", means: "It was only a remark, or somebody else does it.", action: { type: "override", id, status: "Missing" } }] : [];

/** The ways to decide a point. The first is the one that promises least. */
export function choicesFor({ id, kind, quote, question, lacking, stays }: OpenPoint): Choice[] {
  const ask: Choice[] = question ? [{ id: "ask", label: "Ask the client", means: question.text, action: { type: "ask", id } }] : [];
  const confirm = (excluded?: boolean): Action => ({ type: "override", id, status: "Confirmed", ...(excluded !== undefined && { excluded }) });
  /** "No blog" taken in as it stands would say the opposite. */
  const include = (label: string, means: string): Choice =>
    quote && saysNo(quote) ? { id: "write", label, means: "Write what to do, since these words say no. It is marked as added by you.", action: null } : { id: "in", label, means, action: confirm(false) };
  if (stays) {
    return [
      { id: "out", label: "Keep it as it is", means: "The brief will say that nobody changes it.", action: confirm(true) },
      include("Work on it too", "It goes into the brief as something to do."),
      ...ask,
    ];
  }
  if (kind === "exclusion") {
    return [
      { id: "out", label: "Leave it out", means: "The brief will say it is not included.", action: confirm(true) },
      include("Include it", "It goes into the brief as something to build."),
      ...ask,
    ];
  }
  return [
    ...ask,
    { id: "write", label: kind === "missing" || lacking ? "I know the answer" : "I know what they mean", means: "Write it yourself. It is marked as added by you.", action: null },
    // Taken as written, "photos" would read as something the client brings.
    ...(kind === "missing" || lacking ? [] : [{ id: "take", label: "Take it as written", means: "The client\u2019s own words go into the brief.", action: confirm() } as const]),
  ];
}
