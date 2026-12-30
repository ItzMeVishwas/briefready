"use client";

import type { ReactNode } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ActivePill } from "./segmented";

export type Step = "review" | "brief" | "reply";
export type View = "message" | Step;

export interface StepInfo {
  id: View;
  label: string;
  /** A short figure beside the name, and what it means in words. */
  count?: string;
  means?: string;
}

/** The three steps of the work, in the order they are done. On a phone the message is the first of four. */
export function Steps({ steps, active, actions, className }: { steps: StepInfo[]; active: View; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex shrink-0 items-center gap-2", className)}>
      <TabsList variant="line" aria-label="Workspace steps" className="w-full min-w-0 justify-start gap-1 group-data-horizontal/tabs:h-11 lg:w-auto">
        {steps.map((step) => (
          <TabsTrigger key={step.id} value={step.id} className="px-3.5 text-[0.9375rem] after:hidden max-sm:px-2 lg:flex-none">
            {active === step.id && <ActivePill id="step-pill" />}
            <span className="relative flex items-baseline gap-1.5">
              {step.label}
              {step.count && (
                <span aria-hidden className={cn("measure max-[359px]:hidden", active === step.id ? "text-on-selected" : "text-muted-foreground")}>{step.count}</span>
              )}
              {step.means && <span className="sr-only">, {step.means}</span>}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
      {actions && <div className="ml-auto flex shrink-0 items-center">{actions}</div>}
    </div>
  );
}
