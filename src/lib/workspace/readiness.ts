import { DIMENSION_IDS, type DimensionId } from "../dimensions";
import { scopeClarity } from "./clarity";
import { effectiveItems, questionRows, type WorkspaceState } from "./state";

export interface Readiness {
  ready: boolean;
  /** Parts of the brief that still need an answer. */
  open: number;
  total: number;
  /** Questions ticked for the message to the client. */
  questions: number;
}

/** Whether the work can be priced from the brief yet. Every part must be settled. */
export function readiness(state: WorkspaceState): Readiness {
  const { settled, total } = scopeClarity(state);
  return {
    ready: settled === total,
    open: total - settled,
    total,
    questions: questionRows(state).filter((q) => q.included).length,
  };
}

/** "hi" has no request in it. Seven missing parts would only bury that, so the review says it. */
export const foundNothing = (items: Array<{ sourceQuote: string | null; label: string | null }>) =>
  items.length > 0 && items.every((i) => !i.sourceQuote && !i.label);

/** Where a brief line comes from: character positions counted from 1, like the readout. */
export interface Citation {
  itemId: string;
  from: number;
  to: number;
}

/** The proof behind each brief field. A line the user rewrote is theirs, so it cites nothing. */
export function briefCitations(state: WorkspaceState): Record<DimensionId, Citation[]> {
  const proven = effectiveItems(state).filter((i) => i.status === "Confirmed" && i.span);
  return Object.fromEntries(
    DIMENSION_IDS.map((id) => [
      id,
      state.briefEdits[id] !== undefined
        ? []
        : proven
            .filter((i) => i.dimension === id)
            .map((i) => ({ itemId: i.id, from: i.span![0] + 1, to: i.span![1] })),
    ]),
  ) as Record<DimensionId, Citation[]>;
}
