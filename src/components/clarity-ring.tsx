"use client";

import { CircleCheck, CircleDashed, CircleHelp, UserPen } from "lucide-react";
import { motion } from "motion/react";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import type { Clarity, ClarityState } from "@/lib/workspace/clarity";
import { AnimatedNumber } from "./animated-number";

const LOOK: Record<ClarityState, { word: string; color: string; className: string; icon: typeof CircleCheck }> = {
  confirmed: { word: "Confirmed", color: "#34D399", className: "text-confirmed", icon: CircleCheck },
  user: { word: "Added by you", color: "#38BDF8", className: "text-primary", icon: UserPen },
  unclear: { word: "Unclear", color: "#FBBF24", className: "text-unclear", icon: CircleHelp },
  missing: { word: "Missing", color: "#FB7185", className: "text-missing", icon: CircleDashed },
};

/** Seven arcs, one for each dimension. An arc fills when that part of the brief is settled. */
export function ClarityRing({ clarity, onJump }: { clarity: Clarity; onJump: (id: DimensionId) => void }) {
  const { parts, settled, total, percent } = clarity;
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Scope clarity: ${settled} of ${total} parts settled. Show details`}
        data-clarity={percent}
        className="flex h-9 items-center gap-2 rounded-lg px-1.5 text-foreground transition-colors hover:bg-recessed max-lg:h-10"
      >
        <svg aria-hidden viewBox="0 0 36 36" className="size-8 -rotate-90">
          {parts.map((part, i) => {
            const done = part.state === "confirmed" || part.state === "user";
            return (
              <motion.circle
                key={part.id}
                cx={18}
                cy={18}
                r={14}
                fill="none"
                pathLength={70}
                strokeDasharray="7.500 62.500"
                strokeDashoffset={-(i * 10 + 1.25)}
                initial={false}
                animate={{ stroke: LOOK[part.state].color, strokeWidth: done ? 6 : 2, opacity: done ? 1 : 0.75 }}
                transition={{ type: "spring", stiffness: 260, damping: 22 }}
              />
            );
          })}
        </svg>
        <span className="text-[0.8125rem] whitespace-nowrap">
          <AnimatedNumber value={settled} /> of {total}<span className="text-body max-lg:hidden"> settled</span>
        </span>
      </PopoverTrigger>
      <PopoverContent align="center" collisionPadding={12} aria-label="Scope clarity" className="w-80 max-w-[calc(100vw-2rem)] gap-2 p-3">
        <p className="px-2 pt-1 leading-relaxed text-body">
          {settled} of {total} parts of the brief are settled. A part counts when it has proof and nothing in it is
          still Unclear, or when you write it yourself.
        </p>
        <ul>
          {parts.map((part) => {
            const { word, className, icon: Icon } = LOOK[part.state];
            return (
              <li key={part.id}>
                <PopoverClose
                  onClick={() => onJump(part.id)}
                  className="flex min-h-8 w-full items-center justify-between gap-3 rounded-md px-2 text-left text-foreground transition-colors hover:bg-accent"
                >
                  {part.label}
                  <span className={cn("flex items-center gap-1 text-xs font-medium", className)}>
                    <Icon aria-hidden className="size-3.5" />
                    {word}
                  </span>
                </PopoverClose>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
