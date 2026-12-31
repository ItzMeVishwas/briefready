"use client";

import { ArrowRight, CircleCheck, CircleHelp, RotateCcw } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { RefObject } from "react";
import { SlabList } from "@/components/slab-list";
import { Button } from "@/components/ui/button";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import type { Beat } from "@/lib/landing/answer-story";
import { cn } from "@/lib/utils";
import { Actions } from "./cta";

const HONEST = "The answers are examples we wrote. What is accepted and what is sent back is decided by the check your clients get.";
const NOTE = "max-w-[46ch] text-sm leading-relaxed text-muted-foreground";
const SPRING = { type: "spring", stiffness: 260, damping: 30 } as const;
/** How long the finished block stays, counted in steps, and when the ways into the product join it. */
export const STAY = 2.6;
export const OFFER = 0.9;

/** A long line takes two rows of smaller letters, so it is not cut short beside its pane. */
const TWO_ROWS = { always: "text-sm leading-[1.125rem]", phone: "max-sm:text-sm max-sm:leading-[1.125rem]" };
const smaller = (line: string | null) => (line && line.length > 40 ? TWO_ROWS.always : line && line.length > 24 ? TWO_ROWS.phone : "");

/**
 * The brief filling with a client's answers. Where the opening's glass runs, it stays behind this section, and the
 * page's scroll moves it on. Everywhere else it is a list with a stack of panes beside it, and a button moves it on.
 * What fits, what is sent back and what each line says was worked out by the same code that checks real answers.
 */
export function ClientFills({ track, beats, at, onMove, offered, pinned, live }: {
  track: RefObject<HTMLElement | null>;
  beats: Beat[];
  /** The answer the reader has got to. */
  at: number;
  onMove: (at: number) => void;
  /** The finished block has been looked at, so the ways into the product may join it. */
  offered: boolean;
  /** The section stays in place while the page scrolls. */
  pinned: boolean;
  /** The glass is on screen behind it. */
  live: boolean;
}) {
  const last = beats.length - 1;
  const beat = beats[at];
  const whole = beat.settled === beat.parts.length;
  const offer = whole && offered && pinned;

  return (
    <section aria-labelledby="fills-title" data-film={live ? "ready" : undefined} className="relative max-lg:border-t pinned:pointer-events-none pinned:h-[410svh]">
      {/* The answers take this much of the scroll. For the last screen of it the block stands still, and the next sheet slides over it. */}
      <div ref={track as RefObject<HTMLDivElement | null>} aria-hidden className="absolute inset-x-0 top-0 h-full pinned:h-[310svh]" />
      <div className="relative flex items-center py-24 pinned:sticky pinned:top-0 pinned:h-svh pinned:overflow-clip pinned:pt-15 pinned:pb-0">
        <div className="page-grid relative items-center gap-y-8">
          <div className="col-span-12 lg:col-span-4 lg:max-xl:col-span-5 pinned:pointer-events-auto">
            <h2 id="fills-title" className="display text-[clamp(2rem,4.4vw,3.75rem)] short:text-[2.5rem]">Then your client fills the gaps.</h2>
            <p className="mt-5 max-w-[48ch] text-base leading-relaxed text-body short:mt-4 short:text-sm">
              The questions travel as one link. Your client answers on their phone, with no account. An answer that is too vague is asked again on the spot, while they are still there.
            </p>
            <p role="status" className="mt-8 flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground pinned:mt-[clamp(1rem,5svh,3rem)]">
              {whole ? "All seven parts are clear. Ready to price." : `${beat.settled} of ${beat.parts.length} parts are clear`}
            </p>
            <div className="mt-3 min-h-[12.5rem] max-w-[34rem] max-lg:min-h-[10.5rem]">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={offer ? "offer" : (beat.question ?? "start")}
                  initial={{ opacity: 0, y: 26 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -18, transition: { duration: 0.14 } }}
                  transition={SPRING}
                >
                  {offer ? (
                    <>
                      <p className="max-w-[40ch] text-base leading-relaxed text-body">Every line in this block came from the client. Try it with a sample, or with a message of your own.</p>
                      <Actions className="mt-5" />
                    </>
                  ) : beat.question ? (
                    <>
                      <p className="text-base leading-relaxed text-body short:text-sm">{beat.question}</p>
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
                      <p className={cn("mt-2.5 flex items-start gap-1.5 text-base leading-relaxed short:text-sm", beat.nudge ? "text-unclear" : "text-confirmed")}>
                        {beat.nudge ? <CircleHelp aria-hidden className="mt-1 size-4 shrink-0" /> : <CircleCheck aria-hidden className="mt-1 size-4 shrink-0" />}
                        {beat.nudge ?? "Clear enough to put in the brief."}
                      </p>
                    </>
                  ) : (
                    <p className="max-w-[40ch] text-base leading-relaxed text-body">
                      That is all one salon message settles. Each part still open becomes a question.
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="mt-4 pinned:hidden">
              <Button onClick={() => onMove(at === last ? 0 : at + 1)} className="h-11 px-4">
                {at === last ? <><RotateCcw aria-hidden />Start Again</> : <>Next Answer<ArrowRight aria-hidden /></>}
              </Button>
            </div>
            <p className={cn(NOTE, "mt-6 max-lg:hidden short:mt-2")}>{HONEST}</p>
          </div>

          {/* The words in the glass, for anyone who cannot see it, and for every screen without it. */}
          <div className={cn("col-span-12 min-w-0 transition-opacity duration-500 lg:col-span-8 lg:max-xl:col-span-7 lg:pl-8", live && "pointer-events-none opacity-0")}>
            <SlabList
              className="slab-list-big"
              current={at > 0 && at < last ? beat.part : null}
              closed={whole}
              parts={beat.parts.map(({ id, label, state, line }) => ({
                id, label, state,
                line: (
                  <span className="relative block min-h-7 w-full overflow-hidden text-lg leading-7">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span
                        key={line}
                        initial={{ opacity: 0, x: -42 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, transition: { duration: 0.12 } }}
                        transition={{ ...SPRING, delay: 0.16 }}
                        title={line ?? undefined}
                        className={cn("line-clamp-2 w-full", line ? "font-client text-foreground" : "text-base text-body", smaller(line))}
                      >
                        {line ?? TO_BE_CONFIRMED}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                ),
              }))}
            />
            <p className={cn(NOTE, "mt-8 lg:hidden")}>{HONEST}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
