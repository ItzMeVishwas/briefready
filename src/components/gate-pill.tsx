"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import type { Telemetry } from "@/lib/schema";
import { AnimatedNumber } from "./animated-number";

/** Which engine answered, how many quotes were found, and how many claims did not get through. Opens the full count. */
export function GatePill({ telemetry: t, attacksStopped }: { telemetry: Telemetry; attacksStopped: number }) {
  const engine = t.engine === RULES_ONLY_ENGINE ? "built-in rules" : t.engine.split("/").pop();
  const stopped = t.blockedClaims + t.negatedClaims;
  const rows: Array<[string, string]> = [
    ["Engine", t.engine],
    ["Quotes found in the message", String(t.verifiedQuotes)],
    ["Claims blocked, no quote", String(t.blockedClaims)],
    ["Items flagged as exclusions", String(t.negatedClaims)],
    ["Vague terms", String(t.vagueCount)],
    ["Your attacks stopped", String(attacksStopped)],
    ["Time", t.cached ? `${t.latencyMs} ms (reused result)` : `${t.latencyMs} ms`],
  ];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="measure -mr-2 block rounded-lg px-2 py-1 text-right leading-[1.35] max-lg:mr-auto max-lg:-ml-2 max-lg:flex max-lg:items-center max-lg:gap-3 text-body transition-colors hover:bg-recessed hover:text-foreground max-lg:min-h-10"
        >
          <span className="block text-foreground">{engine}</span>
          <span className="block">
            <AnimatedNumber value={t.verifiedQuotes} /> found, <AnimatedNumber value={stopped} />{" "}
            <span className="lg:max-xl:hidden">blocked/negated</span>
            <span className="hidden lg:max-xl:inline">stopped</span>
            <span className="sr-only">. Show gate results</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label="Gate results" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-4">
        <p className="leading-relaxed text-body">
          Every quote is checked against the message by fixed rules, not by the AI. Anything without a match cannot be
          Confirmed.
        </p>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
          {rows.map(([term, value]) => (
            <div key={term} className="contents">
              <dt className="text-muted-foreground">{term}</dt>
              <dd className="measure self-center text-right text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
