import { createNegationGuard, type NegationTrigger } from "../gate/negation";
import { DATE_CLASH, INSTRUCTION, MENTIONED, NOT_YET, UNDECIDED } from "../gate/verifier";
import type { Span, VagueTerm } from "../schema";
import type { EffectiveItem } from "./state";

export interface GateCheck {
  text: string;
  /** Whether the quote came through this check. */
  ok: boolean;
}

/**
 * How the gate reached its answer, worked out from the message on screen. Nothing here is stored:
 * the server sees masked text, where distances differ, and older saved sessions must keep loading.
 */
export interface GateTrace {
  steps: string[];
  result: string;
  /** The same checks in plain sentences, for the readout under the message. */
  checks: GateCheck[];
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

const passed = (text: string): GateCheck => ({ text, ok: true });
const failed = (text: string): GateCheck => ({ text, ok: false });

/** The checks behind one review item, or null when the gate had nothing to check or the user decided. */
export function gateTrace(text: string, item: EffectiveItem, vagueTerms: VagueTerm[]): GateTrace | null {
  if (item.byUser || (item.answer && !item.span)) return null;
  if (item.blockedClaim) {
    const result = "Blocked to Missing";
    return item.reason === INSTRUCTION
      ? { steps: ["Match found", "Order to the AI, not a project detail"], result, checks: [failed("Found, but it is an order to the AI, so it was blocked.")] }
      : { steps: ["No match in the message"], result, checks: [failed("Not found anywhere in the message, so it was blocked.")] };
  }
  if (!item.span) return null;

  const [start, end] = item.span;
  const match = `Match ${start + 1}\u2013${end}`;
  const checks = [passed(`Found at characters ${start + 1} to ${end}.`)];
  if (item.answer) {
    const { text: said, choice } = item.answer;
    const line = choice ? `The client settled it: ${said.toLowerCase()}.` : `The client explained it: \u201c${said.replace(/\s+/g, " ")}\u201d.`;
    return { steps: [match, "Answered by the client"], result: item.status, checks: [...checks, passed(line)] };
  }
  if (item.exclusionFlag) {
    const cue = exclusionTrigger(text, item.span)?.cue;
    checks.push(failed(`${cue ? `\u201c${cue}\u201d` : "Wording nearby"} rules it out.`));
    return { steps: [match, `Negation: ${cue ? `\u201c${cue}\u201d` : "found"}`], result: item.status, checks };
  }
  const vague = vagueTerms.find((t) => start < t.end && end > t.start);
  // The scanner adds vague terms without asking the negation guard, so ask it here before calling it clear.
  const near = createNegationGuard(text).trigger(item.span);
  const negation = near ? `\u201c${text.slice(...near.cue)}\u201d nearby` : "clear";
  const steps = [match, `Negation: ${negation}`, `Vagueness: ${vague ? `\u201c${vague.term}\u201d` : "clear"}`];
  checks.push(
    near ? failed(`\u201c${text.slice(...near.cue)}\u201d nearby may rule it out.`) : passed("Nothing rules it out."),
    vague ? failed(`\u201c${vague.term}\u201d is too vague to promise.`) : passed("No vague words."),
  );
  if (item.reason === DATE_CLASH) {
    steps.push("Dates: clash");
    checks.push(failed("It clashes with another date."));
  } else if (item.reason === UNDECIDED) {
    steps.push("Decided: not yet");
    checks.push(failed("The client has not decided on it."));
  } else if (item.reason === MENTIONED) {
    steps.push("Requested: no");
    checks.push(failed("The client mentions it but does not ask for it."));
  } else if (item.reason === NOT_YET) {
    steps.push("Supplied: not yet");
    checks.push(failed("The client does not have it yet."));
  } else if (item.status === "Unclear" && !vague) {
    steps.push("AI: unsure");
    checks.push(failed("The AI was not sure what it means."));
  }
  return { steps, result: item.status, checks };
}

export const traceSentence = ({ checks }: GateTrace) => checks.map((c) => c.text).join(" ");

/** The compact form, for the proof report. */
export const traceText = ({ steps, result }: GateTrace) => `${steps.join(" \u00b7 ")} \u2192 ${result}`;
