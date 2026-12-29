"use client";

import { Command, Eraser, Gauge, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Telemetry } from "@/lib/schema";
import { AnimatedNumber } from "./animated-number";
import { PiiGuard } from "./pii-guard";

interface Props {
  piiOn: boolean;
  names: string[];
  telemetry: Telemetry | null;
  /** Attacks the user launched and the gate stopped. Never mixed into the review's own counts. */
  attacksStopped: number;
  loading: boolean;
  onPalette: () => void;
  onClear: () => void;
}

export function TopBar({ piiOn, names, telemetry, attacksStopped, loading, onPalette, onClear }: Props) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 px-4 pt-2 pb-1 lg:px-5">
      <div className="mr-auto flex items-baseline gap-3 py-1 max-sm:order-first">
        <h1 className="text-lg font-bold tracking-tight">BriefReady</h1>
        <p className="text-body max-xl:sr-only">Extract. Verify. Never invent.</p>
      </div>
      {loading ? (
        <span className="flex h-9 items-center gap-2 px-2 text-body min-[1400px]:hidden">
          <LoaderCircle aria-hidden className="size-4 animate-spin text-primary" />
          Checking quotes…
        </span>
      ) : (
        telemetry && <GatePill telemetry={telemetry} attacksStopped={attacksStopped} />
      )}
      <div className="max-sm:order-last max-sm:-mx-2 max-sm:w-full">
        <PiiGuard on={piiOn} names={names} />
      </div>
      <Button
        variant="outline"
        onClick={onPalette}
        aria-label="Open the command palette"
        aria-keyshortcuts="Control+K Meta+K"
        className="h-9 bg-card/70 px-2.5 text-body max-sm:order-first max-sm:ml-auto max-lg:h-10 max-lg:min-w-10 dark:bg-card/70"
      >
        <Command aria-hidden />
        <kbd className="font-sans max-lg:hidden">Ctrl K</kbd>
      </Button>
      <Button variant="ghost" onClick={onClear} className="h-9 px-2 text-body max-sm:order-first max-lg:h-10">
        <Eraser aria-hidden />
        Clear Session
      </Button>
    </header>
  );
}

function GatePill({ telemetry: t, attacksStopped }: { telemetry: Telemetry; attacksStopped: number }) {
  const engine = t.engine.split("/").pop();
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
          aria-label={`Gate results: ${engine}, ${t.verifiedQuotes} verified, ${stopped} blocked or negated${attacksStopped > 0 ? `, ${attacksStopped} attacks stopped` : ""}. Show details`}
          className="flex min-h-9 items-center gap-2 rounded-[18px] border border-input bg-card/80 px-3 py-1 text-left text-foreground transition-colors hover:bg-recessed"
        >
          <Gauge aria-hidden className="size-4 shrink-0 text-primary" />
          <span>
            {engine} • <AnimatedNumber value={t.verifiedQuotes} /> verified • <AnimatedNumber value={stopped} /> blocked/negated
            {attacksStopped > 0 && (
              <span data-attacks={attacksStopped} className="text-missing">
                {" "}• <AnimatedNumber value={attacksStopped} /> {attacksStopped === 1 ? "attack" : "attacks"} stopped
              </span>
            )}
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
              <dd className="text-right text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
