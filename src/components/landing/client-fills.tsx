"use client";

import { ArrowRight, CircleCheck, CircleHelp, RotateCcw } from "lucide-react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useRef, useState, type CSSProperties } from "react";
import { SlabList } from "@/components/slab-list";
import { Button } from "@/components/ui/button";
import { useMedia } from "@/lib/client/media";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import type { Beat } from "@/lib/landing/answer-story";
import { cn } from "@/lib/utils";

/** The same as the `pinned` variant in globals.css. */
const PINNED = "(width >= 64rem) and (height >= 36rem) and (prefers-reduced-motion: no-preference)";
const HONEST = "The answers are examples we wrote. What is accepted and what is sent back is decided by the check your clients get.";
const NOTE = "max-w-[52ch] text-[0.8125rem] leading-relaxed text-muted-foreground";
const SPRING = { type: "spring", stiffness: 260, damping: 30 } as const;

/**
 * The brief as seven slabs, filling with a client's answers. On a wide screen it stays in place and the page's scroll
 * moves it on. Everywhere else a button does. What fits, what is sent back and what each line says was worked out by
 * the same code that checks real answers.
 */
export function ClientFills({ beats }: { beats: Beat[] }) {
  const track = useRef<HTMLElement>(null);
  const [at, setAt] = useState(0);
  const pinned = useMedia(PINNED) === true;
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  const turn = useTransform(scrollYProgress, [0, 1], ["-15deg", "9deg"]);
  const lean = useTransform(scrollYProgress, [0, 1], ["5deg", "-7deg"]);
  const last = beats.length - 1;
  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    // The last step gets a longer stretch, so the finished block is seen before the page moves on.
    if (pinned) setAt(Math.min(last, Math.floor(progress * (last + 1.6))));
  });
  const beat = beats[at];
  const whole = beat.settled === beat.parts.length;

  return (
    <section ref={track} aria-labelledby="fills-title" className="border-t pinned:h-[430svh]">
      <div className="flex items-center py-24 pinned:sticky pinned:top-0 pinned:h-svh pinned:overflow-clip pinned:py-0">
        <div className="page-grid items-center gap-y-8">
          <div className="col-span-12 lg:col-span-5">
            <h2 id="fills-title" className="display text-[clamp(2rem,4.4vw,3.75rem)]">Then your client fills the gaps.</h2>
            <p className="mt-5 max-w-[48ch] text-base leading-relaxed text-body">
              The questions travel as one link. Your client answers on their phone, with no account. An answer that is too vague comes back to them, before it ever reaches you.
            </p>
            <div className="mt-8 min-h-[13.5rem] max-w-[34rem] max-lg:min-h-[10.5rem]">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={beat.question ?? "start"}
                  initial={{ opacity: 0, y: 26 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -18, transition: { duration: 0.14 } }}
                  transition={SPRING}
                >
                  {beat.question ? (
                    <>
                      <p className="leading-relaxed text-body">{beat.question}</p>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.p
                          key={beat.answer}
                          initial={{ opacity: 0, x: -14 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -10, transition: { duration: 0.12 } }}
                          transition={{ ...SPRING, delay: 0.06 }}
                          className={cn(
                            "mt-3 w-fit rounded-2xl rounded-tl-md border px-4 py-2.5 font-client text-xl leading-snug text-foreground",
                            beat.nudge ? "border-unclear-border bg-unclear-surface" : "border-confirmed-border bg-confirmed-surface",
                          )}
                        >
                          {beat.answer}
                        </motion.p>
                      </AnimatePresence>
                      <p className={cn("mt-2.5 flex items-start gap-1.5 leading-relaxed", beat.nudge ? "text-unclear" : "text-confirmed")}>
                        {beat.nudge ? <CircleHelp aria-hidden className="mt-1 size-4 shrink-0" /> : <CircleCheck aria-hidden className="mt-1 size-4 shrink-0" />}
                        {beat.nudge ?? "Clear enough to put in the brief."}
                      </p>
                    </>
                  ) : (
                    <p className="max-w-[44ch] text-lg leading-relaxed text-foreground">
                      One salon message settles {beat.settled} of the {beat.parts.length} parts. The rest becomes questions.
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="mt-4 pinned:hidden">
              <Button onClick={() => setAt(at === last ? 0 : at + 1)} className="h-11 px-4">
                {at === last ? <><RotateCcw aria-hidden />Start Again</> : <>Next Answer<ArrowRight aria-hidden /></>}
              </Button>
            </div>
            <p className={cn(NOTE, "mt-6 max-lg:hidden")}>{HONEST}</p>
          </div>

          <motion.div style={(pinned ? { "--turn": turn, "--lean": lean } : {}) as unknown as CSSProperties} className="col-span-12 min-w-0 lg:col-span-7 lg:pl-8">
            <p role="status" className="mb-[clamp(1.5rem,6svh,4rem)] text-lg font-semibold tracking-tight">
              {whole ? "All seven parts are clear. Ready to price." : `${beat.settled} of ${beat.parts.length} parts are clear`}
            </p>
            <SlabList
              className="slab-list-big"
              current={at > 0 && at < last ? beat.part : null}
              closed={whole}
              parts={beat.parts.map(({ id, label, state, line }) => ({
                id, label, state,
                line: (
                  <span className="relative block h-7 w-full overflow-hidden text-lg leading-7">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span
                        key={line}
                        initial={{ opacity: 0, x: -42 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        transition={{ ...SPRING, delay: 0.16 }}
                        title={line ?? undefined}
                        className={cn("block w-full truncate", line ? "font-client text-foreground" : "text-base text-body")}
                      >
                        {line ?? TO_BE_CONFIRMED}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                ),
              }))}
            />
            <p className={cn(NOTE, "mt-8 lg:hidden")}>{HONEST}</p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
