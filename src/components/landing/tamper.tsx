"use client";

import { Check, Quote, RotateCcw, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DIMENSIONS } from "@/lib/dimensions";
import { rewriteLine } from "@/lib/landing/story";
import { checkShared, type SharedBrief } from "@/lib/share/shared-brief";
import { cn } from "@/lib/utils";

/** The check a client's browser makes when it opens a brief link, on a brief the visitor may change. */
export function Tamper({ original }: { original: SharedBrief }) {
  const [brief, setBrief] = useState(original);
  const { parts, claimed, found } = useMemo(() => checkShared(brief), [brief]);
  const lines = parts.flatMap(({ id, lines }) => lines.map((line) => ({ ...line, part: DIMENSIONS.find((d) => d.id === id)!.label })));
  const good = found === claimed;

  return (
    <div data-tamper className="sheet rounded-xl px-5 py-5 sm:px-8 sm:py-6">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className={cn("flex items-center gap-2 text-lg font-medium", good ? "text-confirmed" : "text-missing")}>
          {good ? <Check aria-hidden className="size-5 shrink-0" /> : <X aria-hidden className="size-5 shrink-0" />}
          {good ? `All ${claimed} quotes are in the message` : `${claimed - found} of ${claimed} quotes ${claimed - found === 1 ? "does" : "do"} not hold up`}
        </p>
        {brief !== original && (
          <Button variant="outline" onClick={() => setBrief(original)} className="h-9 px-3 max-lg:h-11"><RotateCcw aria-hidden />Put It Back</Button>
        )}
      </div>
      <ul className="@container mt-3">
        {lines.map(({ part, text, at, proof }, i) => (
          <li key={i} className="grid items-center gap-x-6 gap-y-1.5 border-t py-4 @2xl:grid-cols-[9.5rem_minmax(0,1fr)_14.5rem]">
            <label htmlFor={`tamper-${i}`} className="text-body">{part}</label>
            <Input id={`tamper-${i}`} value={text} maxLength={80} autoComplete="off" onChange={(e) => setBrief(rewriteLine(brief, i, e.target.value))} className="h-10 text-base max-lg:h-11" />
            <p className={cn("flex items-center gap-1.5", proof === "found" ? "text-confirmed" : "text-missing")}>
              {proof === "found" ? <Quote aria-hidden className="size-3.5" /> : <X aria-hidden className="size-3.5" />}
              {proof === "found" ? <>In the message <span className="measure"><span className="sr-only">characters </span>{at![0] + 1}–{at![1]}</span></> : "The message does not say this"}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
