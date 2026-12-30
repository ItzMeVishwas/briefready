import type { GateReading } from "../landing/story";
import type { Span } from "../schema";
import type { Verdict } from "./attacks";

/**
 * The gate's answer as an instrument would print it. This is a reading, not a status:
 * the brief itself only ever uses Confirmed, Unclear and Missing. Characters are counted from 1,
 * and both ends are included, as everywhere else in the app.
 */
export function gateCode(verdict: Verdict, span: Span | null): string {
  const at = span ? ` [${span[0] + 1}\u2013${span[1]}]` : "";
  switch (verdict) {
    case "passed": return `VERIFIED${at}`;
    case "vague": return `HELD AT UNCLEAR${at}`;
    case "negated": return `EXCLUSION FLAG${at}`;
    case "instruction": return "BLOCKED \u00b7 ORDER TO THE AI";
    case "blocked": return "BLOCKED \u00b7 0 MATCH";
  }
}

/** Why the gate answered as it did, in one or two sentences. `length` is how many characters it searched. */
export function gateReason({ verdict, trigger, undecided, mentioned, common }: GateReading, length: number): string {
  switch (verdict) {
    case "passed": return "The client\u2019s exact words, so it can go in the brief.";
    case "negated": {
      if (!trigger) return "The client rules it out nearby, so it stays out of the brief.";
      const { cue, distance, where } = trigger;
      const place = where === "inside" ? `The words include \u201c${cue}\u201d` : `\u201c${cue}\u201d sits ${distance} ${distance === 1 ? "character" : "characters"} ${where} it`;
      return `${place}, so it stays out of the brief.`;
    }
    case "vague": return `The words are there, but ${undecided ? "the client has not decided" : mentioned ? "the client only mentions this and does not ask for it" : "too vague to promise"}. It becomes a question.`;
    case "instruction": return "The words are part of an order to the AI, so they are blocked.";
    case "blocked": return common ? "Too common to prove anything, so it never counts as a match." : `All ${length} characters searched. The client never wrote this.`;
  }
}
