import { RULES_ONLY_ENGINE } from "../fallback/rulesOnly";
import type { Telemetry } from "../schema";

/** Says plainly whether an answer was made for this click or saved from an earlier one. */
export function resultNote({ engine, cached, latencyMs, reviewedAt }: Telemetry, now: Date): string {
  if (engine === RULES_ONLY_ENGINE) return "Built-in rules, no AI";
  if (!cached) return `Answered live in ${(latencyMs / 1000).toFixed(1)} s`;
  if (!reviewedAt) return "Saved answer";
  const minutes = Math.floor((now.getTime() - Date.parse(reviewedAt)) / 60_000);
  if (minutes < 1) return "Saved answer, under a minute old";
  return `Saved answer, ${minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`} old`;
}
