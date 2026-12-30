"use client";

import { Compass } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { declineGuide, useShouldAsk } from "@/lib/client/guide";
import { cn } from "@/lib/utils";

/** Late enough for the page to be read first. */
const ASK_AFTER_MS = 1400;

/** Asks a first-time visitor whether they want to be shown around. It covers no button and takes no focus. */
export function GuideOffer({ onStart, className }: { onStart: () => void; className?: string }) {
  const ask = useShouldAsk();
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
      className={cn("fixed z-35 w-[19rem] animate-in rounded-xl border border-input bg-popover p-4 text-body lift duration-300 ease-settle fade-in-0 slide-in-from-top-2 max-lg:inset-x-3 max-lg:bottom-3 max-lg:w-auto", className)}
    >
      <p role="status">
        <span className="block text-base font-semibold text-foreground">New here?</span>
        <span className="mt-0.5 block text-[0.9375rem] leading-relaxed">A short guide shows what to press and what it does.</span>
      </p>
      <div className="mt-3 flex items-center gap-1">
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
