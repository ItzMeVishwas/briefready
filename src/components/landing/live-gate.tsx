"use client";

import { useDeferredValue, useId, useMemo, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { readClaim, type GateReading } from "@/lib/landing/story";
import type { Status } from "@/lib/schema";
import type { Verdict } from "@/lib/redteam/attacks";
import { cn } from "@/lib/utils";
import { Ruler } from "./ruler";

const EXAMPLES = ["booking form", "blog", "online payments"];

const RESULT: Record<Verdict, { status: Status; label?: string; mark: string; tone: "confirmed" | "unclear" | "missing"; say: (r: GateReading, length: number) => string }> = {
  passed: {
    status: "Confirmed", mark: "evidence-confirmed", tone: "confirmed",
    say: ({ span }) => `Characters ${span![0] + 1} to ${span![1]} match exactly. It can go in the brief.`,
  },
  negated: {
    status: "Unclear", label: "Exclusion flag", mark: "evidence-excluded", tone: "missing",
    say: () => "The words are there, but the client is ruling them out nearby. It stays out of the brief.",
  },
  vague: {
    status: "Unclear", mark: "evidence-unclear", tone: "unclear",
    say: () => "The words are there, but too vague to promise. It becomes a question.",
  },
  blocked: {
    status: "Missing", mark: "", tone: "missing",
    say: (_, length) => `Searched all ${length} characters. This phrase appears 0 times, so it is blocked.`,
  },
  instruction: {
    status: "Missing", mark: "", tone: "missing",
    say: () => "The words are part of an order to the AI, so they are blocked.",
  },
};

/** The real gate, running in the visitor's browser on every keystroke. */
export function LiveGate({ text }: { text: string }) {
  const [claim, setClaim] = useState("blog");
  const id = useId();
  const checked = useDeferredValue(claim.trim());
  const reading = useMemo(() => (checked ? readClaim(text, checked) : null), [text, checked]);
  const result = reading && RESULT[reading.verdict];
  const span = reading?.span ?? null;

  return (
    <div>
      <p className="font-client text-[1.75rem] leading-[1.5] text-foreground">
        {span && result ? (
          <>
            {text.slice(0, span[0])}
            <mark className={cn("evidence text-inherit", result.mark)}>{text.slice(...span)}</mark>
            {text.slice(span[1])}
          </>
        ) : text}
      </p>
      <Ruler
        text={text}
        className="mt-6 h-9"
        window={reading?.verdict === "negated" ? reading.window : null}
        spans={span && result ? [{ from: span[0] + 1, to: span[1], tone: result.tone }] : []}
      />

      <div className="mt-8 grid grid-cols-8 gap-x-6 gap-y-5">
        <div className="col-span-8 md:col-span-4">
          <label htmlFor={id} className="mb-2 block font-medium text-foreground">Claim something about this message</label>
          <Input
            id={id}
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            maxLength={80}
            autoComplete="off"
            spellCheck={false}
            className="h-12 px-3.5 font-client text-lg text-foreground md:text-lg"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                aria-pressed={claim === example}
                onClick={() => setClaim(example)}
                className="min-h-10 rounded-md border border-input px-3 text-foreground transition-colors hover:bg-recessed aria-pressed:border-primary aria-pressed:bg-selected"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
        <div role="status" data-live-verdict={reading?.verdict} className="col-span-8 min-h-24 md:col-span-4 md:pt-7">
          {reading && result ? (
            <>
              <StatusBadge status={result.status} label={result.label} />
              <p className="mt-2 max-w-[44ch] text-base leading-relaxed text-foreground">{result.say(reading, text.length)}</p>
            </>
          ) : (
            <p className="text-base text-body">Type a claim, or pick one.</p>
          )}
        </div>
      </div>
    </div>
  );
}
