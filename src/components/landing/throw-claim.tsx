"use client";

import { useId, useState, type FormEvent } from "react";
import { Input } from "@/components/ui/input";

const EXAMPLES = ["Five pages", "landing page", "ASAP"];

/** The visitor plays the dishonest AI. The real gate decides, and the scene above acts out the answer. */
export function ThrowClaim({ onThrow, className }: { onThrow: (claim: string) => void; className?: string }) {
  const id = useId();
  const [claim, setClaim] = useState("");
  const send = (value: string) => {
    const sent = value.trim();
    if (!sent) return;
    setClaim(sent);
    onThrow(sent);
  };

  return (
    <form
      data-guide="claim"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        send(claim);
      }}
      className={className}
    >
      <div className="mb-1 flex flex-wrap items-center gap-x-4 text-body lg:max-xl:gap-x-3 lg:max-xl:text-[0.8125rem]">
        <label htmlFor={id} className="font-medium text-foreground">Throw a claim</label>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => send(example)}
            className="min-h-8 rounded-sm font-medium text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary max-lg:min-h-11 lg:max-xl:nth-3:hidden"
          >
            {example}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          id={id}
          value={claim}
          onChange={(e) => setClaim(e.target.value)}
          maxLength={40}
          autoComplete="off"
          spellCheck={false}
          placeholder="Online payments"
          className="h-11 min-w-0 flex-1 px-3.5 text-base text-foreground md:text-base"
        />
        <button
          type="submit"
          disabled={!claim.trim()}
          className="h-11 shrink-0 rounded-lg border border-input px-5 text-base font-semibold text-foreground transition-[color,background-color,border-color,scale] duration-200 ease-settle hover:border-primary hover:bg-selected active:scale-[0.98] disabled:text-muted-foreground disabled:hover:border-input disabled:hover:bg-transparent"
        >
          Throw It
        </button>
      </div>
    </form>
  );
}
