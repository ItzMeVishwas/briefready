"use client";

import { useDeferredValue, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { GateReadout } from "@/components/gate-readout";
import { Input } from "@/components/ui/input";
import { readClaim, SANDBOX_CLAIMS, type GateReading } from "@/lib/landing/story";
import { SAMPLES } from "@/lib/samples";
import { cn } from "@/lib/utils";
import { Desk } from "./desk";

const MARK = { passed: "evidence-confirmed", vague: "evidence-unclear", negated: "evidence-excluded", blocked: "", instruction: "" } as const;
const messages = SAMPLES.filter((s) => SANDBOX_CLAIMS.some((c) => c.sample === s.id));

/** The real gate, running in the visitor's browser on every keystroke. */
export function LiveGate({ start }: { start: string }) {
  const [claim, setClaim] = useState("Don't include a blog");
  const [sample, setSample] = useState(start);
  const picks = useRef(0);
  const [run, setRun] = useState<number | null>(0);
  const id = useId();
  const checked = useDeferredValue(claim.trim());
  const { text } = messages.find((s) => s.id === sample) ?? messages[0];
  const reading = useMemo(() => (checked ? readClaim(text, checked) : null), [text, checked]);

  const pick = (made: boolean) => SANDBOX_CLAIMS.filter((c) => Boolean(c.made) === made).map((c) => (
    <button
      key={c.claim}
      type="button"
      aria-pressed={claim === c.claim}
      onClick={() => {
        setClaim(c.claim);
        setRun(++picks.current);
        if (c.sample) setSample(c.sample);
      }}
      className={cn(
        "min-h-11 rounded-md border border-input px-3 text-foreground transition-[background-color,border-color,scale] duration-200 ease-settle hover:bg-recessed active:scale-[0.98] aria-pressed:border-primary aria-pressed:bg-selected",
        !made && "font-client text-base",
      )}
    >
      {c.claim}
    </button>
  ));

  return (
    <div data-sandbox={sample} className="grid gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_22rem] xl:gap-x-20">
      <div className="min-w-0">
        <Desk messages={messages} shown={sample} claim={checked} reading={reading} run={run} mark={(words, found) => <Marked text={words} reading={found} />} />
        <p role="status" data-live-verdict={reading?.verdict} className="min-h-14 text-base leading-relaxed">
          {reading ? <GateReadout reading={reading} length={text.length} /> : <span className="text-body">Type a claim, or pick one.</span>}
        </p>
      </div>
      <div className="space-y-7 max-lg:border-t max-lg:pt-6">
        <div>
          <h3 className="mb-2.5 font-medium text-foreground">Words the client wrote</h3>
          <div className="flex flex-wrap gap-2">{pick(false)}</div>
        </div>
        <div>
          <h3 className="mb-2.5 font-medium text-foreground">Claims an AI might make up</h3>
          <div className="flex flex-wrap gap-2">{pick(true)}</div>
        </div>
        <div>
          <label htmlFor={id} className="mb-2.5 block font-medium text-foreground">Or type your own claim</label>
          <Input
            id={id}
            value={claim}
            onChange={(e) => {
              setClaim(e.target.value);
              setRun(null);
            }}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            className="h-12 px-3.5 text-base text-foreground md:text-base"
          />
        </div>
      </div>
    </div>
  );
}

/** The message with the claim marked, and the words that ruled it out when there are any. */
function Marked({ text, reading: { verdict, span, trigger } }: { text: string; reading: GateReading }) {
  if (!span) return text;
  const cue = trigger && trigger.where !== "inside" ? [{ at: trigger.span, node: (words: string) => <mark key="cue" data-cue className="rounded-[2px] bg-missing-surface text-inherit outline-1 outline-offset-1 outline-missing outline-dashed">{words}</mark> }] : [];
  const parts = [
    { at: span, node: (words: string) => <mark key={`${verdict}-${span[0]}-${span[1]}`} className={cn("evidence evidence-lit text-inherit", MARK[verdict])}>{words}</mark> },
    ...cue,
  ].sort((a, b) => a.at[0] - b.at[0]);
  const out: ReactNode[] = [];
  let from = 0;
  for (const { at, node } of parts) {
    out.push(text.slice(from, at[0]), node(text.slice(...at)));
    from = at[1];
  }
  return [...out, text.slice(from)];
}
