"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import type { Clarity } from "@/lib/workspace/clarity";
import { CLARITY_LOOK } from "./clarity-ring";

/** Degrees the stack turns when the pointer reaches an edge. */
const TURN = 9;

/**
 * The seven parts of the brief as slabs. A settled part is solid. An open one is only an outline, so what is still
 * unknown can be seen at a glance. The stack is a picture of the list beside it, and the list is what gets read out.
 * It takes the room a short message leaves, and stays away when there is none.
 */
export function ScopeStack({ clarity: { parts, settled, total }, current, fresh, onJump }: {
  clarity: Clarity;
  /** The part the highlighted review item belongs to. */
  current: DimensionId | null;
  fresh: boolean;
  onJump: (id: DimensionId) => void;
}) {
  const [hovered, setHovered] = useState<DimensionId | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const lifted = hovered ?? current;

  const turn = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    stage.current?.style.setProperty("--turn", `${(((event.clientX - left) / width) * 2 - 1) * TURN}deg`);
    stage.current?.style.setProperty("--lean", `${(1 - ((event.clientY - top) / height) * 2) * (TURN / 3)}deg`);
  };
  const rest = () => {
    setHovered(null);
    stage.current?.style.removeProperty("--turn");
    stage.current?.style.removeProperty("--lean");
  };

  return (
    <div className="scope-room">
      <section aria-label="Scope so far" data-scope-stack onPointerMove={turn} onPointerLeave={rest} className="scope-stack">
        <div ref={stage} aria-hidden className="scope-stage">
          {parts.map((part, i) => (
            <span
              key={part.id}
              data-state={part.state}
              data-lifted={lifted === part.id || undefined}
              style={{ "--level": parts.length - 1 - i, "--from-middle": (parts.length - 1) / 2 - i } as CSSProperties}
              className={cn("scope-plate", CLARITY_LOOK[part.state].className, fresh && "scope-plate-in")}
            />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <ul>
            {parts.map((part) => {
              const { word, className, icon: Icon } = CLARITY_LOOK[part.state];
              return (
                <li key={part.id} className="scope-row">
                  <button
                    type="button"
                    onClick={() => onJump(part.id)}
                    onPointerEnter={() => setHovered(part.id)}
                    onFocus={() => setHovered(part.id)}
                    onBlur={() => setHovered(null)}
                    data-lifted={lifted === part.id || undefined}
                    className="group flex h-full w-full items-center gap-2 rounded-md pr-2 text-left text-body transition-colors hover:text-foreground data-lifted:text-foreground"
                  >
                    <span aria-hidden className="h-px w-5 shrink-0 max-lg:hidden bg-border transition-colors group-data-lifted:bg-current" />
                    <span className="min-w-0 truncate">{part.label}</span>
                    <span className={cn("ml-auto flex shrink-0 items-center gap-1 text-xs font-medium", className)}>
                      <Icon aria-hidden className="size-3.5" />
                      {word}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <p className="sr-only">{settled} of {total} parts settled</p>
      </section>
    </div>
  );
}
