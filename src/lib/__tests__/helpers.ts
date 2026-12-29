import type { DimensionId } from "@/lib/dimensions";
import type { Proposal, Status } from "@/lib/schema";

export function propose(
  dimension: DimensionId,
  sourceQuote: string | null,
  status: Status = "Confirmed",
  claim: string | null = sourceQuote,
): Proposal {
  return { dimension, sourceQuote, status, claim };
}
