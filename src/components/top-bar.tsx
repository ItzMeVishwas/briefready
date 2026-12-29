"use client";

import { Eraser, Gauge, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Telemetry } from "@/lib/schema";
import { PiiGuard } from "./pii-guard";

interface Props {
  piiOn: boolean;
  names: string[];
  telemetry: Telemetry | null;
  loading: boolean;
  onClear: () => void;
}

export function TopBar({ piiOn, names, telemetry, loading, onClear }: Props) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2 lg:px-5">
      <div className="mr-auto flex items-baseline gap-3 py-1 max-sm:order-first">
        <h1 className="text-lg font-bold tracking-tight">BriefReady</h1>
        <p className="text-muted-foreground max-xl:sr-only">Extract. Verify. Never invent.</p>
      </div>
      {loading ? (
        <span className="flex h-9 items-center gap-2 px-2 text-body">
          <LoaderCircle aria-hidden className="size-4 animate-spin text-primary" />
          Checking quotes
        </span>
      ) : (
        telemetry && <GatePill telemetry={telemetry} />
      )}
      <div className="max-sm:order-last max-sm:-mx-2 max-sm:w-full">
        <PiiGuard on={piiOn} names={names} />
      </div>
      <Button variant="ghost" onClick={onClear} className="h-9 px-2 text-body max-sm:order-first max-sm:ml-auto">
        <Eraser aria-hidden />
        Clear Session
      </Button>
    </header>
  );
}

function GatePill({ telemetry: t }: { telemetry: Telemetry }) {
  const engine = t.engine.split("/").pop();
  const stopped = t.blockedClaims + t.negatedClaims;
  const rows: Array<[string, string]> = [
    ["Engine", t.engine],
    ["Quotes found in the message", String(t.verifiedQuotes)],
    ["Claims blocked, no quote", String(t.blockedClaims)],
    ["Items flagged as exclusions", String(t.negatedClaims)],
    ["Vague terms", String(t.vagueCount)],
    ["Time", t.cached ? `${t.latencyMs} ms (reused result)` : `${t.latencyMs} ms`],
  ];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Gate results: ${engine}, ${t.verifiedQuotes} verified, ${stopped} blocked or negated. Show details`}
          className="flex min-h-9 items-center gap-2 rounded-full border border-input bg-card px-3 text-foreground transition-colors hover:bg-recessed"
        >
          <Gauge aria-hidden className="size-4 text-primary" />
          <span>
            {engine} • {t.verifiedQuotes} verified • {stopped} blocked/negated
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
