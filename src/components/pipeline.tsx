"use client";

import { Check, LoaderCircle } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * How many stages are finished. Follows real events: masking happens before the request leaves,
 * and the gate's answer arrives together with the extraction.
 */
export type PipelineProgress = 0 | 1 | 2 | 4;

const SPRING = { type: "spring", stiffness: 420, damping: 24 } as const;

/** The four stages of the review that is running now, and how much each of them really has to do. */
export function Pipeline({ done, piiOn, hidden, length, className }: {
  done: PipelineProgress;
  piiOn: boolean;
  /** How many personal details were found, and how many characters there are to read. */
  hidden: number;
  length: number;
  className?: string;
}) {
  const amounts = [piiOn && (hidden === 0 ? "nothing to hide" : `${hidden} hidden`), `${length.toLocaleString("en")} characters`];
  const stages = [
    piiOn ? "PII Masked Locally" : "PII Guard Off",
    done === 1 ? "Extracting 7 Dimensions" : "7 Dimensions Extracted",
    done === 2 ? "Quote-Span Gate Verifying" : "Quote-Span Gate",
    "Verified Result",
  ];
  return (
    <ol aria-label="Review stages" className={cn("flex flex-col gap-2.5 text-sm", className)}>
      {stages.map((stage, i) => {
        const finished = i < done;
        const active = i === done;
        return (
          <li key={i} className="flex items-center" aria-current={active ? "step" : undefined}>
            <motion.span
              aria-hidden
              initial={false}
              animate={{ scale: active ? 1.15 : 1 }}
              transition={SPRING}
              className={cn(
                "mr-1.5 grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-200",
                finished ? "border-primary bg-primary text-primary-foreground" : active ? "border-primary text-primary" : "border-input",
              )}
            >
              {finished ? <Check className="size-3" strokeWidth={3} /> : active && <LoaderCircle className="size-3 animate-spin" />}
            </motion.span>
            <span className={cn("whitespace-nowrap transition-colors duration-200", finished || active ? "text-foreground" : "text-muted-foreground")}>
              {stage}
              {i <= done && amounts[i] && <span className="ml-2 font-normal text-muted-foreground">{amounts[i]}</span>}
              <span className="sr-only">{finished ? ", done" : active ? ", in progress" : ", waiting"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
