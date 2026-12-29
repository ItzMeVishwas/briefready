import { createNegationGuard, type NegationTrigger } from "../gate/negation";
import { DATE_CLASH, INSTRUCTION } from "../gate/verifier";
import type { Span, VagueTerm } from "../schema";
import type { EffectiveItem } from "./state";

/**
 * How the gate reached its answer, worked out from the message on screen. Nothing here is stored:
 * the server sees masked text, where distances differ, and older saved sessions must keep loading.
 */
export interface GateTrace {
  steps: string[];
  result: string;
}

export interface ExclusionTrigger extends Pick<NegationTrigger, "distance" | "where"> {
  /** The client's own wording, such as "Don't". */
  cue: string;
}

/** The wording that raised an Exclusion flag. Null when it cannot be told from the message alone. */
export function exclusionTrigger(text: string, span: Span): ExclusionTrigger | null {
  // A hidden detail is longer here than the token the server measured, so look through the whole sentence next.
  const found = createNegationGuard(text).trigger(span) ?? createNegationGuard(text, Infinity).trigger(span);
  return found && { cue: text.slice(...found.cue), distance: found.distance, where: found.where };
}

/** The checks behind one review item, or null when the gate had nothing to check or the user decided. */
export function gateTrace(text: string, item: EffectiveItem, vagueTerms: VagueTerm[]): GateTrace | null {
  if (item.byUser) return null;
  if (item.blockedClaim) {
    const steps = item.reason === INSTRUCTION ? ["Match found", "Order to the AI, not a project detail"] : ["No match in the message"];
    return { steps, result: "Blocked to Missing" };
  }
  if (!item.span) return null;

  const [start, end] = item.span;
  const match = `Match ${start + 1}\u2013${end}`;
  if (item.exclusionFlag) {
    const cue = exclusionTrigger(text, item.span)?.cue;
    return { steps: [match, `Negation: ${cue ? `\u201c${cue}\u201d` : "found"}`], result: item.status };
  }
  const vague = vagueTerms.find((t) => start < t.end && end > t.start);
  // The scanner adds vague terms without asking the negation guard, so ask it here before calling it clear.
  const near = createNegationGuard(text).trigger(item.span);
  const negation = near ? `\u201c${text.slice(...near.cue)}\u201d nearby` : "clear";
  const steps = [match, `Negation: ${negation}`, `Vagueness: ${vague ? `\u201c${vague.term}\u201d` : "clear"}`];
  if (item.reason === DATE_CLASH) steps.push("Dates: clash");
  else if (item.status === "Unclear" && !vague) steps.push("AI: unsure");
  return { steps, result: item.status };
}

export const traceText = ({ steps, result }: GateTrace) => `${steps.join(" \u00b7 ")} \u2192 ${result}`;
