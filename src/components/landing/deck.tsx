"use client";

import { motion, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface Shot {
  id: string;
  content: string;
  line: string;
  alt: string;
  /** Where the view moves in on the screen, in percent. */
  look: readonly [number, number];
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (t: number) => t * t * (3 - 2 * t);
/** For how much of each step the front screen stays where it is. */
const HOLD = 0.62;

/** Runs on in steps: it stays with one screen for a while, and then goes over to the next. */
const paced = (progress: number, count: number) => {
  const at = progress * (count - 1 + HOLD);
  const step = Math.min(count - 1, Math.floor(at));
  return step === count - 1 ? step : step + ease(clamp((at - step - HOLD) / (1 - HOLD)));
};

/**
 * The screens of the workspace, one behind the other. The page's scroll moves the view in on the front one, lays it
 * down, and brings up the next.
 */
export function Deck({ shots, title, className }: { shots: readonly Shot[]; title: string; className?: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  const { scrollYProgress } = useScroll({ target: track, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (p) => setCurrent(Math.round(paced(p, shots.length))));
  /** Seen from the side while the screens change, and almost straight on while one is being read. */
  const turned = useTransform(scrollYProgress, (p) => {
    const at = paced(p, shots.length);
    const between = Math.sin((at % 1) * Math.PI);
    return `rotateX(${4 + between * 5}deg) rotateY(${-9 - between * 13}deg) rotateZ(${between * 1.2}deg)`;
  });
  const go = (i: number) => {
    const box = track.current!;
    const room = box.offsetHeight - window.innerHeight;
    window.scrollTo({ top: box.getBoundingClientRect().top + window.scrollY + (room * (i + HOLD * 0.4)) / (shots.length - 1 + HOLD), behavior: "smooth" });
  };

  return (
    <div ref={track} className={cn("h-[340svh] border-t", className)}>
      <div className="sticky top-0 flex h-svh items-center overflow-clip pt-15">
        <div className="page-grid items-center">
          <div className="relative z-10 col-span-4">
            <h2 className="display text-[clamp(2rem,4.4vw,3.75rem)] short:text-[2.5rem]">{title}</h2>
            <ol className="mt-[clamp(1.25rem,5svh,3rem)]">
              {shots.map(({ id, content, line }, i) => (
                <li key={id} className="relative border-l border-border pl-5">
                  <motion.span aria-hidden initial={false} animate={{ scaleY: i === current ? 1 : 0 }} transition={{ type: "spring", stiffness: 300, damping: 34 }} className="absolute inset-y-0 -left-px w-0.5 origin-top bg-primary" />
                  <button
                    type="button"
                    aria-current={i === current ? "step" : undefined}
                    onClick={() => go(i)}
                    className="min-h-11 w-full rounded-sm text-left text-lg font-semibold tracking-tight text-muted-foreground transition-colors hover:text-foreground aria-[current]:text-foreground short:min-h-10"
                  >
                    {content}
                  </button>
                  {/* Its height changes, so it is a grid row: nothing has to be measured. */}
                  <div className={cn("grid transition-[grid-template-rows,opacity] duration-300 ease-settle", i === current ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0")}>
                    <p className="max-w-[36ch] overflow-hidden text-base leading-relaxed text-body"><span className="block pb-3">{line}</span></p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          {/* On a wide window it runs on into the margin of the page. */}
          <figure className="relative col-span-8 -mr-[max(0rem,(100vw-84rem)/3)] pl-[clamp(0rem,3vw,3rem)] perspective-[1700px]">
            <motion.div style={{ transform: turned }} className="relative ml-auto aspect-[1440/900] max-h-[calc(100svh-11rem)] max-w-full transform-3d">
              {shots.map((shot, i) => <Screen key={shot.id} shot={shot} index={i} count={shots.length} progress={scrollYProgress} front={i === current} />)}
            </motion.div>
            <figcaption className="mt-6 text-right text-[0.8125rem] text-muted-foreground">Real screenshots of the salon sample, answered live.</figcaption>
          </figure>
        </div>
      </div>
    </div>
  );
}

function Screen({ shot, index, count, progress, front }: { shot: Shot; index: number; count: number; progress: MotionValue<number>; front: boolean }) {
  /** How many screens lie in front of this one. Below 0 it has been laid down. */
  const depth = useTransform(progress, (p) => index - paced(p, count));
  const transform = useTransform(depth, (d) =>
    d >= 0
      ? `translate3d(${d * 3.4}%, ${-d * 3.2}%, ${-d * 150}px)`
      : `translate3d(${-d * 30}%, ${-d * 40}%, ${-d * 240}px) rotateX(${d * 68}deg)`,
  );
  const opacity = useTransform(depth, (d) => (d >= 0 ? clamp(4 - d) : 1 - clamp((-d - 0.45) / 0.45)));
  const visibility = useTransform(depth, (d) => (d > -0.95 && d < 3.9 ? "visible" : "hidden"));
  const shade = useTransform(depth, (d) => Math.min(0.72, Math.max(0, d) * 0.4));
  /** While a screen is in front, the view goes on moving in on what it is about. */
  const scale = useTransform(progress, (p) => 1 + 0.5 * ease(clamp((p * (count - 1 + HOLD) - index + 0.12) / HOLD)));
  return (
    <motion.div style={{ transform, opacity, visibility, zIndex: count - index }} className="lift absolute inset-0 origin-bottom overflow-clip rounded-xl border border-sheet-edge bg-background">
      <motion.div style={{ scale, transformOrigin: `${shot.look[0]}% ${shot.look[1]}%` }} className="size-full">
        {(["dark", "light"] as const).map((theme) => (
          <Image
            key={theme}
            src={`/tour/${shot.id}-${theme}-wide.webp`}
            alt={front ? shot.alt : ""}
            width={1440}
            height={900}
            sizes="(max-width: 80rem) 90vw, 82rem"
            className={cn("block size-full object-cover object-top", theme === "light" ? "dark:hidden" : "light:hidden")}
          />
        ))}
      </motion.div>
      <motion.span aria-hidden style={{ opacity: shade }} className="absolute inset-0 bg-background" />
    </motion.div>
  );
}
