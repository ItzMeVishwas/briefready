"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useId, useMemo, useState, type ReactNode } from "react";
import { GateReadout } from "@/components/gate-readout";
import { Input } from "@/components/ui/input";
import { readClaim, SANDBOX_CLAIMS, STORY_SAMPLE, type GateReading } from "@/lib/landing/story";
import { SAMPLES } from "@/lib/samples";
import { cn } from "@/lib/utils";
import { sampleHref } from "@/lib/workspace/sample-link";
import { Ruler } from "./ruler";

const MARK = { passed: "evidence-confirmed", vague: "evidence-unclear", negated: "evidence-excluded", blocked: "", instruction: "" } as const;
const TICKS = { passed: "confirmed", vague: "unclear", negated: "missing", blocked: "missing", instruction: "missing" } as const;
const messages = SAMPLES.filter((s) => SANDBOX_CLAIMS.some((c) => c.sample === s.id));

/** The real gate, running in the visitor's browser on every keystroke. */
export function LiveGate({ start }: { start: string }) {
  const [claim, setClaim] = useState("Don't include a blog");
  const [sample, setSample] = useState(start);
  const id = useId();
  const checked = useDeferredValue(claim.trim());
  const { text } = messages.find((s) => s.id === sample) ?? messages[0];
  const reading = useMemo(() => (checked ? readClaim(text, checked) : null), [text, checked]);
  const span = reading?.span ?? null;

  const pick = (made: boolean) => SANDBOX_CLAIMS.filter((c) => Boolean(c.made) === made).map((c) => (
    <button
      key={c.claim}
      type="button"
      aria-pressed={claim === c.claim}
      onClick={() => {
        setClaim(c.claim);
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
    <div data-sandbox={sample}>
      {/* Both messages share one cell, so changing between them moves nothing below. */}
      <div className="grid">
        {messages.map((s) => {
          const shown = s.text === text;
          return (
            <div key={s.id} className={cn("col-start-1 row-start-1 transition-opacity duration-300", !shown && "invisible opacity-0")}>
              <p className="mb-3 text-body">{s.title}</p>
              <p className="font-client text-[1.625rem] leading-[1.5] text-foreground">
                {shown && reading ? <Marked text={text} reading={reading} /> : s.text}
              </p>
            </div>
          );
        })}
      </div>
      <Ruler
        text={text}
        className="mt-6 h-9"
        window={reading?.verdict === "negated" ? reading.window : null}
        spans={span && reading ? [{ from: span[0] + 1, to: span[1], tone: TICKS[reading.verdict] }] : []}
      />
      <p role="status" data-live-verdict={reading?.verdict} className="mt-4 min-h-14 text-base leading-relaxed">
        {reading ? <GateReadout reading={reading} length={text.length} /> : <span className="text-body">Type a claim, or pick one.</span>}
      </p>

      <div className="mt-6 grid grid-cols-8 gap-x-6 gap-y-6 border-t pt-6">
        <div className="col-span-8 md:col-span-4">
          <h4 className="mb-2.5 font-medium text-foreground">Words the client wrote</h4>
          <div className="flex flex-wrap gap-2">{pick(false)}</div>
        </div>
        <div className="col-span-8 md:col-span-4">
          <h4 className="mb-2.5 font-medium text-foreground">Claims an AI might make up</h4>
          <div className="flex flex-wrap gap-2">{pick(true)}</div>
        </div>
        <div className="col-span-8 md:col-span-4">
          <label htmlFor={id} className="mb-2.5 block font-medium text-foreground">Or type your own claim</label>
          <Input
            id={id}
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            className="h-12 px-3.5 text-base text-foreground md:text-base"
          />
        </div>
        <p className="col-span-8 flex items-end md:col-span-4">
          <Link href={sampleHref(STORY_SAMPLE.id)} className="group inline-flex min-h-12 items-center gap-2 rounded-sm text-base font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
            Try Salon WhatsApp Case
            <ArrowRight aria-hidden className="size-4 transition-transform duration-200 ease-settle group-hover:translate-x-0.5" />
          </Link>
        </p>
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
