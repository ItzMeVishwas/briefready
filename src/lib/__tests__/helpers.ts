import type { DimensionId } from "@/lib/dimensions";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { buildReview } from "@/lib/review";
import type { Proposal, Status } from "@/lib/schema";
import { initialState, reduce, type Action, type WorkspaceState } from "@/lib/workspace/state";

export function propose(
  dimension: DimensionId,
  sourceQuote: string | null,
  status: Status = "Confirmed",
  claim: string | null = sourceQuote,
): Proposal {
  return { dimension, sourceQuote, status, claim };
}

/** A workspace with a finished review, answered by the built-in rules unless proposals are given. */
export function reviewedState(text: string, proposals: Proposal[] = rulesOnly(text), start: WorkspaceState = initialState): WorkspaceState {
  const { items, vagueTerms, ...counts } = buildReview(text, proposals);
  const telemetry = { engine: "test", vagueCount: vagueTerms.length, cached: false, latencyMs: 1, ...counts };
  return reduce(start, { type: "reviewed", text, response: { items, vagueTerms, telemetry } });
}
export const apply = (state: WorkspaceState, ...actions: Action[]) => actions.reduce(reduce, state);
