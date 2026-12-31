import { itemText } from "../composer/brief";
import { DIMENSION_IDS, type DimensionId } from "../dimensions";
import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
import { scopeClarity } from "./clarity";
import { effectiveItems, questionRows, type WorkspaceState } from "./state";

export interface Readiness {
  ready: boolean;
  /** Parts of the brief that still need an answer. */
  open: number;
  total: number;
  /** Questions ticked for the message to the client. */
  questions: number;
  /** No AI has read the message. The built-in rules know common wording only, so a detail may be missing without a word. */
  byRules: boolean;
}

/** Whether the work can be priced from the brief yet. Every part must be settled. */
export function readiness(state: WorkspaceState): Readiness {
  const { settled, total } = scopeClarity(state);
  return {
    ready: settled === total,
    open: total - settled,
    total,
    questions: questionRows(state).filter((q) => q.included).length,
    byRules: state.reviewed?.response.telemetry.engine === RULES_ONLY_ENGINE,
  };
}

/** "hi" has no request in it. Seven missing parts would only bury that, so the review says it. */
export const foundNothing = (items: Array<{ sourceQuote: string | null; label: string | null }>) =>
  items.length > 0 && items.every((i) => !i.sourceQuote && !i.label);

/** Only an AI that has read the message can say it holds no request. The built-in rules may simply not have understood it. */
export const nothingFound = (engine: string) =>
  engine === RULES_ONLY_ENGINE
    ? {
        title: "The built-in rules found no request",
        body: "They read English, and only common wording. If your client did ask for something, try the AI again or select their words in the message.",
      }
    : {
        title: "There is no request in this message",
        body: "Nothing in it says what the client wants, so all seven parts are missing. Paste the message where they describe the work, or send them the questions.",
      };

/** Where a brief line comes from: character positions counted from 1, like the readout. */
export interface Citation {
  itemId: string;
  from: number;
  to: number;
  /** Which line of the brief it proves, counted from 0. */
  line: number;
}

/** The proof behind each brief field. A line the user rewrote is theirs, so it cites nothing, and a refusal proves nothing the user took in anyway. The lines around it keep their proof. */
export function briefCitations(state: WorkspaceState): Record<DimensionId, Citation[]> {
  const settled = effectiveItems(state).filter((i) => i.status === "Confirmed" && i.label);
  return Object.fromEntries(
    DIMENSION_IDS.map((id) => [
      id,
      settled
        .filter((i) => i.dimension === id)
        .map((i, line) => ({ i, line: state.briefEdits[id] === undefined ? line : state.briefEdits[id].split("\n").findIndex((l) => l.trim() === itemText(i)) }))
        .flatMap(({ i, line }) => (i.span && line >= 0 && !i.against && !i.reworded && !i.takenBack ? [{ itemId: i.id, from: i.span[0] + 1, to: i.span[1], line }] : [])),
    ]),
  ) as Record<DimensionId, Citation[]>;
}
