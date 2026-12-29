"use client";

import { useId, useState, type FormEvent } from "react";
import { ExclusionFlag, StatusBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { readClaim, type GateReading } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import { cn } from "@/lib/utils";
import { RESULT } from "./verdicts";

const EXAMPLES = ["Five pages", "landing page", "ASAP"];

/** The visitor plays the dishonest AI. The real gate decides, and the scene above acts out the answer. */
export function ThrowClaim({ text, onThrow, className }: {
  text: string;
  onThrow: (claim: string, verdict: Verdict) => void;
  className?: string;
}) {
  const id = useId();
  const [claim, setClaim] = useState("");
  const [answer, setAnswer] = useState<{ claim: string; reading: GateReading } | null>(null);

  const send = (value: string) => {
    const sent = value.trim();
    if (!sent) return;
    const reading = readClaim(text, sent);
    setClaim(sent);
    setAnswer({ claim: sent, reading });
    onThrow(sent, reading.verdict);
  };
  const result = answer && RESULT[answer.reading.verdict];

  return (
    <form
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        send(claim);
      }}
      className={className}
    >
      <label htmlFor={id} className="mb-2 block font-medium text-foreground">Try to get something past the gate</label>
      <div className="flex max-w-xl gap-2">
        <Input
          id={id}
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          placeholder="Online payments"
          className="h-12 min-w-0 flex-1 px-3.5 text-base text-foreground md:text-base"
        />
        <button
          type="submit"
          disabled={!claim.trim()}
          className="h-12 shrink-0 rounded-lg border border-input px-5 text-base font-semibold text-foreground transition-colors hover:border-primary hover:bg-selected disabled:text-muted-foreground disabled:hover:border-input disabled:hover:bg-transparent"
        >
          Throw It
        </button>
      </div>
      <div className="mt-2 flex min-h-12 max-w-xl items-start sm:items-center">
        <p role="status" data-thrown={answer?.reading.verdict} className={cn("text-body", !answer && "sr-only")}>
          {answer && result && (
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {answer.reading.verdict === "negated" ? <ExclusionFlag /> : <StatusBadge status={result.status} label={result.label} />}
              {result.say(answer.reading, text.length)}
            </span>
          )}
        </p>
        {!answer && (
          <div className="flex flex-wrap items-center gap-x-4 text-body">
            Or throw
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => send(example)}
                className="min-h-10 rounded-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary"
              >
                {example}
              </button>
            ))}
          </div>
        )}
      </div>
    </form>
  );
}
