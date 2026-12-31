"use client";

import { useInView, useMotionValue, useScroll } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { useCalm, useGraphics, useWide } from "@/lib/client/media";
import { useTurn } from "@/lib/client/turns";
import type { Beat } from "@/lib/landing/answer-story";
import type { HeroPhrase } from "@/lib/landing/story";
import type { StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";
import { Actions } from "./cta";
import { Still } from "./still";

const StoryCanvas = dynamic(() => import("./story-canvas").then((m) => m.StoryCanvas), { ssr: false });
const NO_PHRASES: HeroPhrase[] = [];
const NO_GUESSES: string[] = [];

/** The way in. The brief from the top of the page stands beside it, finished: its bars rise, fill and close once more. */
export function Start({ beats }: { beats: Beat[] }) {
  const place = useRef<HTMLElement>(null);
  const calm = useCalm();
  const able = useGraphics();
  const wide = useWide();
  const turn = useTurn("brief", useInView(place, { margin: "30% 0px" }));
  const [status, setStatus] = useState<StageStatus>("loading");
  const { scrollYProgress: seen } = useScroll({ target: place, offset: ["start end", "end end"] });
  /** Everything that comes before the answers lies behind it. */
  const past = useMotionValue(1);
  const [refused, setRefused] = useState(false);
  const picture = calm || able === false || wide === false || refused;
  const report = useCallback((next: StageStatus) => {
    setStatus(next);
    // The glass resets what it reports when it goes, so this is remembered here.
    if (next === "unavailable") setRefused(true);
  }, []);

  return (
    <section ref={place} aria-labelledby="start-title" className="relative flex items-center overflow-clip py-24 lg:min-h-svh lg:py-20">
      {!picture && able && turn && (
        <div className={cn("absolute inset-0 transition-opacity duration-500", status !== "ready" && "opacity-0")}>
          <StoryCanvas phrases={NO_PHRASES} beats={beats} beat={beats.at(-1)!} guesses={NO_GUESSES} gone={past} tried={past} seen={seen} wide onStatus={report} />
        </div>
      )}
      <div className="pointer-events-none page-grid relative items-center gap-y-10">
        <div className="pointer-events-auto col-span-12 lg:col-span-5">
          <h2 data-rise id="start-title" className="display text-[clamp(2.25rem,4.6vw,4.25rem)]">
            Bring the message you’re not sure how to quote.
          </h2>
          <Actions className="mt-8" />
        </div>
        {picture && <div className="col-span-12 lg:col-span-7 lg:col-start-6"><Still of="block" className="h-auto w-full" /></div>}
      </div>
    </section>
  );
}
