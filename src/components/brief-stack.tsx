"use client";

import { AnimatePresence, motion } from "motion/react";
import type { SoFar } from "@/lib/answers/draft";
import { TO_BE_CONFIRMED, type DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { SlabList } from "./slab-list";

/** The brief while the client answers it. An answer that is clear enough makes its part solid. */
export function BriefStack({ soFar: { clarity, lines }, current, closed, asked, onJump }: {
  soFar: SoFar;
  /** The part the question on screen is about. */
  current: DimensionId | null;
  /** There are no more questions. */
  closed: boolean;
  asked: DimensionId[];
  onJump: (id: DimensionId) => void;
}) {
  const { parts, settled, total } = clarity;
  const whole = settled === total;
  return (
    <section aria-label="Your brief so far" className="self-start lg:sticky lg:top-6">
      <h2 className="text-lg font-semibold tracking-tight">Your brief so far</h2>
      <p role="status" className="mt-0.5 text-body">{whole ? "All seven parts are clear." : `${settled} of ${total} parts are clear.`}</p>
      <SlabList
        className="mt-9 -ml-2"
        current={current}
        closed={closed && whole}
        parts={parts.map(({ id, label, state }) => {
          const text = lines[id].map((l) => l.text).join("; ");
          return {
            id, label, state,
            onOpen: asked.includes(id) ? () => onJump(id) : undefined,
            line: (
              <span className="relative block h-6 w-full overflow-hidden text-base">
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span
                    key={text}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -14 }}
                    transition={{ type: "spring", stiffness: 380, damping: 34 }}
                    title={text || undefined}
                    className={cn("block w-full truncate", text ? "text-foreground" : "text-body")}
                  >
                    {text || TO_BE_CONFIRMED}
                  </motion.span>
                </AnimatePresence>
              </span>
            ),
          };
        })}
      />
    </section>
  );
}
