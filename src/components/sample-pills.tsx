"use client";

import { useId } from "react";
import { SAMPLES, type Sample } from "@/lib/samples";
import { cn } from "@/lib/utils";
import { ActivePill } from "./segmented";

interface Props {
  draft: string;
  onSample: (sample: Sample) => void;
  className?: string;
}

/** The four sample messages. One click fills the box and reviews it. */
export function SamplePills({ draft, onSample, className }: Props) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={cn("flex shrink-0 flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-2", className)}>
      <span id={id} className="mr-1 text-body max-sm:col-span-2">Try a sample</span>
      {SAMPLES.map((s) => (
        <button
          key={s.id}
          type="button"
          title={s.description}
          data-early={s.id}
          aria-pressed={draft === s.text}
          onClick={() => onSample(s)}
          className="h-9 rounded-full border border-input px-4 whitespace-nowrap text-foreground transition-[background-color,border-color,scale] duration-200 ease-spring hover:border-primary hover:bg-selected active:scale-[0.98] aria-pressed:border-primary aria-pressed:bg-selected max-lg:h-11"
        >
          {s.title}
        </button>
      ))}
    </div>
  );
}

/** The same four once there is a review on screen: quiet tabs in the top bar, one click from any other case. */
export function SampleTabs({ draft, onSample }: Props) {
  return (
    <div role="group" aria-label="Samples" className="flex min-w-0 gap-0.5 max-lg:hidden">
      {SAMPLES.map((s) => (
        <button
          key={s.id}
          type="button"
          title={s.description}
          aria-pressed={draft === s.text}
          onClick={() => onSample(s)}
          className="relative h-9 rounded-lg px-3 whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-pressed:text-foreground lg:max-xl:px-1.5 lg:max-xl:text-[0.8125rem]"
        >
          {draft === s.text && <ActivePill id="sample-tab" className="border-transparent bg-recessed" />}
          <span className="relative">{s.title}</span>
        </button>
      ))}
    </div>
  );
}
