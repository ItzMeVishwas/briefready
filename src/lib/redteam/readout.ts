import type { Span } from "../schema";
import type { Verdict } from "./attacks";

/**
 * The gate's answer as an instrument would print it. This is a reading, not a status:
 * the brief itself only ever uses Confirmed, Unclear and Missing.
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
