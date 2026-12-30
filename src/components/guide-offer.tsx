"use client";

import { Compass } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { declineGuide, useShouldAsk } from "@/lib/client/guide";
import { cn } from "@/lib/utils";

/** Late enough for the page to be read first. */
const ASK_AFTER_MS = 1400;

const onScroll = (listener: () => void) => {
  window.addEventListener("scroll", listener, { passive: true });
  return () => window.removeEventListener("scroll", listener);
};
/** Whether the first screen is behind the reader. */
const pastTheFold = () => window.scrollY > window.innerHeight * 0.4;
/** Whether the reader has begun to read. On a wide screen the workspace never scrolls as a page. */
const reading = () => window.scrollY > 80;

/**
 * Asks a first-time visitor whether they want to be shown around. It covers no button and takes no focus.
 * `slim` is one line on a wide screen. Either kind folds away once the visitor scrolls on, and the compass above stays.
 */
export function GuideOffer({ onStart, slim = false, className }: { onStart: () => void; slim?: boolean; className?: string }) {
  const ask = useShouldAsk();
  const tucked = useSyncExternalStore(onScroll, slim ? pastTheFold : reading, () => false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), ASK_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  if (!ask || !ready) return null;
  return (
    <section
      aria-label="Guide"
      data-guide-offer
      inert={tucked}
      className={cn(
        "fixed z-35 w-[19rem] animate-in rounded-xl border border-input bg-popover p-4 text-body lift duration-300 ease-settle fade-in-0 slide-in-from-top-2 max-lg:inset-x-3 max-lg:bottom-3 max-lg:w-auto",
        "origin-bottom-left transition-[opacity,scale,translate,visibility] max-lg:origin-bottom",
        slim && "origin-top-right lg:flex lg:w-auto lg:items-center lg:gap-3 lg:py-1.5 lg:pr-1.5",
        tucked && "invisible -translate-y-3 scale-90 opacity-0 max-lg:translate-y-3",
        className,
      )}
    >
      <p role="status">
        <span className="block text-base font-semibold text-foreground">New here?</span>
        <span className={cn("mt-0.5 block text-[0.9375rem] leading-relaxed", slim && "sr-only")}>A short guide shows what to press and what it does.</span>
      </p>
      <div className={cn("mt-3 flex items-center gap-1", slim && "lg:mt-0")}>
        <Button onClick={onStart} className="h-9 px-3.5 font-semibold max-lg:h-11">Show Me Around</Button>
        <Button variant="ghost" onClick={declineGuide} className="h-9 px-3 max-lg:h-11">No Thanks</Button>
      </div>
    </section>
  );
}

/** Starts the guide again, from the bar at the top of either page. */
export function GuideButton({ onStart, className }: { onStart: () => void; className?: string }) {
  return (
    <button
      type="button"
      data-guide-start
      aria-label="Show me around"
      title="Show me around"
      onClick={onStart}
      className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-body transition-colors hover:bg-recessed hover:text-foreground max-lg:size-11", className)}
    >
      <Compass aria-hidden className="size-[1.125rem]" />
    </button>
  );
}
