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

export function Pipeline({ done, running, piiOn, vertical, className }: {
  done: PipelineProgress;
  running: boolean;
  piiOn: boolean;
  vertical?: boolean;
  className?: string;
}) {
  const stages = [
    piiOn ? "PII Masked Locally" : "PII Guard Off",
    running && done === 1 ? "Extracting 7 Dimensions" : "7 Dimensions Extracted",
    running && done === 2 ? "Quote-Span Gate Verifying" : "Quote-Span Gate",
    "Verified Result",
  ];
  return (
    <ol aria-label="Review stages" className={cn("flex text-[0.8125rem]", vertical ? "flex-col gap-2.5" : "items-center", className)}>
      {stages.map((stage, i) => {
        const finished = i < done;
        const active = running && i === done;
        return (
          <li key={i} className="flex items-center" aria-current={active ? "step" : undefined}>
            {i > 0 && !vertical && (
              <span aria-hidden className="relative mx-2 h-px w-5 bg-border">
                <motion.span
                  className="absolute inset-0 origin-left bg-primary"
                  initial={false}
                  animate={{ scaleX: finished || active ? 1 : 0 }}
                  transition={SPRING}
                />
              </span>
            )}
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
              <span className="sr-only">{finished ? ", done" : active ? ", in progress" : ", waiting"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
