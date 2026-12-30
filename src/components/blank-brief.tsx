"use client";

import { AnimatePresence, motion } from "motion/react";
import { useFirstLook } from "@/lib/client/first-look";
import { DIMENSIONS } from "@/lib/dimensions";
import type { Status } from "@/lib/schema";
import { cn } from "@/lib/utils";
import type { ClarityState } from "@/lib/workspace/clarity";
import { SlabList } from "./slab-list";

const MARK: Record<Status, string> = { Confirmed: "evidence-confirmed", Unclear: "evidence-unclear", Missing: "" };
const STATE: Record<Status, ClarityState> = { Confirmed: "confirmed", Unclear: "unclear", Missing: "missing" };

/**
 * The brief before there is anything to write in it: the seven parts every brief has to fill. While a message is in
 * the box, the built-in rules already read it here, in the browser, and each part shows the words they found.
 */
export function BlankBrief({ text, className }: { text: string; className?: string }) {
  const look = useFirstLook(text);
  return (
    <section aria-labelledby="blank-brief" className={cn("sheet flex h-full min-h-0 flex-col overflow-y-auto rounded-xl px-6 py-5 max-sm:px-3", className)}>
      <h2 id="blank-brief" className="flex items-baseline justify-between gap-3 text-lg font-semibold tracking-tight">
        Project brief
        {look && <span className="text-sm font-normal tracking-normal text-body">{look.touched} of 7 parts mentioned</span>}
      </h2>
      <SlabList
        className="mt-[clamp(1.5rem,4svh,2.75rem)] -ml-1"
        parts={DIMENSIONS.map(({ id, label }, i) => {
          const part = look?.parts[i];
          return {
            id, label,
            state: part ? STATE[part.status] : null,
            line: (
              <span className="relative flex h-7 w-full min-w-0 gap-x-2.5 overflow-hidden mask-r-from-[calc(100%-1.5rem)]">
                <AnimatePresence initial={false} mode="popLayout">
                  {part?.quotes.map((q, n) => (
                    <motion.span
                      key={`${n}-${q.text}`}
                      layout="position"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, transition: { duration: 0.1 } }}
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1], delay: n * 0.03 }}
                      className="shrink-0 font-client text-[1.0625rem] leading-7 whitespace-nowrap text-foreground"
                    >
                      <span className={cn("evidence evidence-lit", q.excluded ? "evidence-excluded" : MARK[q.status])}>{q.text}</span>
                    </motion.span>
                  ))}
                </AnimatePresence>
              </span>
            ),
          };
        })}
      />
      <p className="mt-auto max-w-[56ch] pt-6 leading-relaxed text-body">
        {look
          ? "A first look by built-in rules, in your browser. Nothing has been sent. The review reads deeper and writes the questions."
          : "Each part is filled with words your client wrote. What they never said becomes a question for them."}
      </p>
    </section>
  );
}
