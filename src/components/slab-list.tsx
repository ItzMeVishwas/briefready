"use client";

import type { CSSProperties, ReactNode } from "react";
import type { DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import type { ClarityState } from "@/lib/workspace/clarity";
import { CLARITY_LOOK } from "./clarity-ring";

export interface SlabPart {
  id: DimensionId;
  label: string;
  /** Null before anything was read. */
  state: ClarityState | null;
  /** What the part says. Nothing leaves the line empty. */
  line: ReactNode;
  onOpen?: () => void;
}

/**
 * The seven parts of the brief, each as a line with a slab lying level with it. A part that is settled is solid, and
 * an open one is an outline. The slabs only repeat what the lines say, so the lines are what gets read out.
 */
export function SlabList({ parts, current = null, closed = false, className }: {
  parts: SlabPart[];
  current?: DimensionId | null;
  /** Everything is settled, so the parts come together into one block. */
  closed?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("slab-list flex items-stretch", className)}>
      <div aria-hidden className="scope-stage" data-closed={closed || undefined}>
        {parts.map(({ id, state }, i) => (
          <span
            key={id}
            data-state={state ?? "blank"}
            data-lifted={(current === id && !closed) || undefined}
            style={{ "--level": parts.length - 1 - i, "--from-middle": (parts.length - 1) / 2 - i } as CSSProperties}
            className={cn("scope-plate scope-plate-in", state ? CLARITY_LOOK[state].className : "text-input")}
          />
        ))}
      </div>
      <ul className="min-w-0 flex-1">
        {parts.map(({ id, label, state, line, onOpen }) => {
          const look = cn("flex h-full w-full flex-col justify-center rounded-lg px-3 text-left transition-colors max-sm:pr-0", current === id && !closed && "bg-selected");
          const { word, className: tone, icon: Icon } = CLARITY_LOOK[state ?? "missing"];
          const row = (
            <>
              <span className="flex items-center gap-2 text-sm text-muted-foreground max-sm:gap-1.5 max-sm:text-[0.8125rem]">
                <span className="truncate">{label}</span>
                {state && <span className={cn("flex shrink-0 items-center gap-1 text-[0.8125rem] font-medium", tone)}><Icon aria-hidden className="size-3.5" />{word}</span>}
              </span>
              {line}
            </>
          );
          return (
            <li key={id} data-slab={state ?? undefined} className="scope-row">
              {onOpen ? <button type="button" onClick={onOpen} className={cn(look, "hover:bg-recessed")}>{row}</button> : <div className={look}>{row}</div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
