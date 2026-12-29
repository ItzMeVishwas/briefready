import { verifyProposals } from "../gate/verifier";
import type { ReviewItem } from "../schema";

export type ProofState = "holds" | "lost" | "negated";

export interface ProofCheck {
  /** "different" means no quote survives, so this is another message rather than an edit. */
  state: "same" | "edited" | "different";
  results: Record<string, ProofState>;
  held: number;
  total: number;
}

/** Runs every quote from the last review through the gate again, against the message as it reads now. */
export function recheckEvidence(reviewed: string, draft: string, items: ReviewItem[]): ProofCheck {
  const cited = items.filter((i) => i.span && i.sourceQuote);
  const total = cited.length;
  if (draft === reviewed) return { state: "same", results: {}, held: total, total };

  const fresh = verifyProposals(
    draft,
    cited.map(({ dimension, sourceQuote }) => ({ dimension, claim: sourceQuote, sourceQuote, status: "Confirmed" })),
  ).items;
  const results = Object.fromEntries(
    cited.map((item, i): [string, ProofState] => [
      item.id,
      !fresh[i].span ? "lost" : fresh[i].exclusionFlag && !item.exclusionFlag ? "negated" : "holds",
    ]),
  );
  const outcomes = Object.values(results);
  if (outcomes.every((r) => r === "lost")) return { state: "different", results: {}, held: 0, total };
  return { state: "edited", results, held: outcomes.filter((r) => r === "holds").length, total };
}
