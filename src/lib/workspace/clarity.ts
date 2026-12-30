import type { DimensionId } from "../dimensions";
import { briefRows, effectiveItems, type WorkspaceState } from "./state";

export type ClarityState = "confirmed" | "user" | "unclear" | "missing";

export interface Clarity {
  parts: Array<{ id: DimensionId; label: string; state: ClarityState }>;
  settled: number;
  /** Parts whose brief line holds something proven while another detail in them is still Unclear. */
  partly: number;
  total: number;
  percent: number;
}

/**
 * How much of the brief is settled. A dimension counts only when its brief field is filled
 * and nothing in it is still Unclear, or when the user wrote the field themselves.
 */
export function scopeClarity(state: WorkspaceState): Clarity {
  const items = effectiveItems(state);
  let partly = 0;
  const parts = briefRows(state).map(({ id, label, unresolved, byUser }) => {
    const open = items.some((i) => i.dimension === id && i.status === "Unclear");
    const written = state.briefEdits[id] !== undefined;
    const settled = !unresolved && (written || !open);
    const part: ClarityState = settled ? (byUser ? "user" : "confirmed") : open ? "unclear" : "missing";
    if (!settled && !unresolved) partly++;
    return { id, label, state: part };
  });
  const settled = parts.filter((p) => p.state === "confirmed" || p.state === "user").length;
  return { parts, settled, partly, total: parts.length, percent: Math.round((settled / parts.length) * 100) };
}
