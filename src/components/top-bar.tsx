"use client";

import { Command, Eraser, FlaskConical, Gauge, LoaderCircle, ShieldAlert } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Telemetry } from "@/lib/schema";
import { AnimatedNumber } from "./animated-number";
import { Brand } from "./brand";
import { PiiGuard } from "./pii-guard";

interface Props {
  piiOn: boolean;
  names: string[];
  telemetry: Telemetry | null;
  /** Attacks the user launched and the gate stopped. Never mixed into the review's own counts. */
  attacksStopped: number;
  loading: boolean;
  onAttack: () => void;
  onPalette: () => void;
  onClear: () => void;
}

export function TopBar({ piiOn, names, telemetry, attacksStopped, loading, onAttack, onPalette, onClear }: Props) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-2 px-4 py-2 max-lg:gap-x-1 max-sm:px-3 lg:gap-x-3 lg:px-5">
      <h1 className="sr-only">BriefReady workspace</h1>
      <div className="mr-auto"><Brand /></div>
      {loading ? (
        <span className="flex h-9 items-center gap-2 px-2 whitespace-nowrap text-body max-lg:order-2 max-lg:h-10 max-sm:px-1 min-[1600px]:hidden">
          <LoaderCircle aria-hidden className="size-4 animate-spin text-primary" />
          Checking<span className="-ml-1 max-sm:hidden">quotes</span>
        </span>
      ) : (
        telemetry && <div className="max-lg:order-2"><GatePill telemetry={telemetry} attacksStopped={attacksStopped} /></div>
      )}
      <div className="max-lg:order-1 max-lg:mr-auto max-lg:-ml-2">
        <PiiGuard on={piiOn} names={names} />
      </div>
      <ToolsMenu onAttack={onAttack} onPalette={onPalette} onClear={onClear} />
      {/* Below lg there are always two rows, so nothing moves when a result arrives. */}
      <span aria-hidden className="basis-full lg:hidden" />
    </header>
  );
}

function ToolsMenu({ onAttack, onPalette, onClear }: Pick<Props, "onAttack" | "onPalette" | "onClear">) {
  const trigger = useRef<HTMLButtonElement>(null);
  /**
   * Overlays give focus back to whatever had it when they opened. A menu item is gone by then,
   * so the choice waits until the menu has closed and its button has the focus.
   */
  const chosen = useRef<(() => void) | null>(null);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} variant="outline" className="h-9 bg-transparent px-3 text-body max-lg:h-10 max-sm:px-2.5 dark:bg-transparent">
          <FlaskConical aria-hidden className="max-lg:hidden" />
          Lab &amp; Tools
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-72 p-1.5"
        onCloseAutoFocus={(event) => {
          const run = chosen.current;
          if (!run) return;
          event.preventDefault();
          chosen.current = null;
          trigger.current?.focus();
          run();
        }}
      >
        <DropdownMenuItem onSelect={() => (chosen.current = onAttack)} className="items-start gap-2.5 px-2.5 py-2">
          <ShieldAlert aria-hidden className="mt-0.5" />
          <span>
            <span className="block font-medium text-foreground">Try to Break the Gate</span>
            <span className="block text-[0.8125rem] text-muted-foreground">Play a dishonest AI and see what gets stopped</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => (chosen.current = onPalette)} aria-keyshortcuts="Control+K Meta+K" className="gap-2.5 px-2.5 py-2">
          <Command aria-hidden />
          <span className="flex-1 font-medium text-foreground">Command palette</span>
          <kbd className="measure text-muted-foreground">Ctrl K</kbd>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onClear} className="gap-2.5 px-2.5 py-2">
          <Eraser aria-hidden />
          <span className="font-medium text-foreground">Clear Session</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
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
          className="measure flex min-h-9 items-center gap-2 rounded-lg px-2 text-left text-body transition-colors hover:bg-recessed hover:text-foreground max-lg:min-h-10 max-sm:px-1"
        >
          <Gauge aria-hidden className="size-4 shrink-0 text-muted-foreground max-lg:hidden" />
          <span>
            <span className="max-sm:block max-sm:leading-tight">{engine}<span className="max-sm:hidden">, </span></span>
            <AnimatedNumber value={t.verifiedQuotes} /><span className="max-sm:hidden"> {t.verifiedQuotes === 1 ? "quote" : "quotes"}</span> found, <AnimatedNumber value={stopped} /> blocked<span className="max-sm:hidden">/negated</span>
            <span className="sr-only">. Show gate results</span>
            {attacksStopped > 0 && (
              <span data-attacks={attacksStopped} className="text-missing max-sm:hidden">
                {", "}<AnimatedNumber value={attacksStopped} /> {attacksStopped === 1 ? "attack" : "attacks"} stopped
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
              <dd className="measure self-center text-right text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
