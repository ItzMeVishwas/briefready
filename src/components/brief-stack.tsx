"use client";

import { AnimatePresence, motion } from "motion/react";
import type { CSSProperties } from "react";
import type { SoFar } from "@/lib/answers/draft";
import { DIMENSIONS, TO_BE_CONFIRMED, type DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { CLARITY_LOOK } from "./clarity-ring";

/**
 * The brief while the client answers it. Every part is a slab that lies level with its line, and an answer that is
 * clear enough makes it solid. At the end the slabs close into one block. The picture repeats what the list says.
 */
export function BriefStack({ soFar: { clarity, lines }, current, closed, asked, onJump }: {
  soFar: SoFar;
  /** The part the question on screen is about. */
  current: DimensionId | null;
  /** The questions are done, so the parts come together. */
  closed: boolean;
  asked: DimensionId[];
  onJump: (id: DimensionId) => void;
}) {
  const { parts, settled, total } = clarity;
  const whole = settled === total;
  return (
    <section aria-label="Your brief so far" className="brief-stack self-start lg:sticky lg:top-6">
      <h2 className="text-lg font-semibold tracking-tight">Your brief so far</h2>
      <p role="status" className="mt-0.5 text-body">{whole ? "All seven parts are clear." : `${settled} of ${total} parts are clear.`}</p>
      <div className="mt-9 flex items-stretch">
        <div aria-hidden className="brief-stage-room">
          <div className="scope-stage" data-closed={(closed && whole) || undefined}>
            {parts.map((part, i) => (
              <span
                key={part.id}
                data-state={part.state}
                data-lifted={(current === part.id && !closed) || undefined}
                style={{ "--level": total - 1 - i, "--from-middle": (total - 1) / 2 - i } as CSSProperties}
                className={cn("scope-plate scope-plate-in", CLARITY_LOOK[part.state].className)}
              />
            ))}
          </div>
        </div>
        <ul className="min-w-0 flex-1">
          {DIMENSIONS.map(({ id, label }, i) => {
            const { word, className, icon: Icon } = CLARITY_LOOK[parts[i].state];
            const own = lines[id];
            const text = own.map((l) => l.text).join("; ");
            const row = (
              <>
                <span className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                  {label}
                  {text && <span className={cn("flex items-center gap-1 text-xs font-medium", className)}><Icon aria-hidden className="size-3.5" />{word}</span>}
                </span>
                <span className="relative block h-6 overflow-hidden text-base">
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span
                      key={text}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -14 }}
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                      title={text || undefined}
                      className={cn("block w-full truncate", text ? "text-foreground" : className)}
                    >
                      {text || <span className="flex items-center gap-1.5"><Icon aria-hidden className="size-3.5" />{TO_BE_CONFIRMED}</span>}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </>
            );
            const look = cn("flex h-full w-full flex-col justify-center rounded-lg px-3 text-left transition-colors", current === id && !closed && "bg-selected");
            return (
              <li key={id} className="scope-row">
                {asked.includes(id) ? <button type="button" onClick={() => onJump(id)} className={cn(look, "hover:bg-recessed")}>{row}</button> : <div className={look}>{row}</div>}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
