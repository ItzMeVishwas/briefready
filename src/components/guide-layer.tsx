"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useEffect, useEffectEvent, useId, useRef, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { moveGuide, stopGuide, type Guide } from "@/lib/client/guide";
import { useWide } from "@/lib/client/media";
import { inView, mixBox, placeCard, unite, type Box } from "@/lib/guide/place";
import type { GuideStep } from "@/lib/guide/steps";
import type { Status } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./status-badge";

/** How long the light takes from one part to the next. */
const TRAVEL_MS = 420;
/** Room between a part and the frame around it. */
const PAD = 6;
/** Parts that have just been swapped in may need a moment. After that the step is shown without a frame. */
const PATIENCE_MS = 500;

const MEANING: Array<[Status, string]> = [
  ["Confirmed", "Your client wrote it."],
  ["Unclear", "They wrote it, but nobody could plan with it."],
  ["Missing", "They never said it. It becomes a question."],
];

/** Pages that were left stay in the document, hidden, so only what is on screen counts. */
const visible = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector)).find((el) => el.getClientRects().length > 0);
const boxOf = (el: Element): Box => {
  const { left, top, width, height } = el.getBoundingClientRect();
  return { left, top, width, height };
};
const settle = (t: number) => 1 - (1 - t) ** 4;
const put = (el: HTMLElement, { left, top, width, height }: Box, pad: number) => {
  el.style.transform = `translate(${left - pad}px, ${top - pad}px)`;
  el.style.width = `${width + pad * 2}px`;
  el.style.height = `${height + pad * 2}px`;
};

/**
 * The guide: one part of the page in the light, and a card beside it that says what it is for. Nothing is locked.
 * The page keeps working, so a visitor can press what the card talks about, or simply go on with their own work.
 */
export function GuideLayer({ steps, guide, calm, waiting = false, paused = false, nextLabel, onNext, onShow, onEnd }: {
  steps: GuideStep[];
  guide: Guide;
  calm: boolean;
  /** The review is running, and the parts to talk about are not there yet. */
  waiting?: boolean;
  /** A window is open over the page. The guide waits under it. */
  paused?: boolean;
  nextLabel?: string;
  /** Does what a step is about. Returns true when that also takes the guide on. */
  onNext?: (step: GuideStep) => boolean;
  /** Brings the part a step is about on screen, before the step is shown. */
  onShow?: (step: GuideStep) => void;
  /** After the last step, or when the visitor closes the guide. The focus has to go somewhere. */
  onEnd: (finished: boolean) => void;
}) {
  const step = steps[guide.at];
  const last = guide.at === steps.length - 1;
  const wide = useWide() ?? true;
  const id = useId();
  const card = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  /** Where the light and the card are now, so the next step can start from there. */
  const lit = useRef<Box | null>(null);

  const go = (at: number) => {
    onShow?.(steps[at]);
    moveGuide(at);
  };
  const end = (finished: boolean) => {
    stopGuide();
    onEnd(finished);
  };
  const next = () => {
    if (step.next && onNext?.(step)) return;
    if (last) end(true);
    else go(guide.at + 1);
  };
  const back = () => guide.at > guide.first && go(guide.at - 1);

  const targets = wide ? step.target : (step.narrow ?? step.target);
  const follow = useEffectEvent(() => ({ targets, press: step.press, waiting }));

  useEffect(() => {
    if (paused) return;
    let running = 0;
    let moved = false;
    let pressed: HTMLElement | undefined;
    const from = lit.current;
    const began = performance.now();

    const tick = (now: number) => {
      running = requestAnimationFrame(tick);
      const [box_, light, ring] = [card.current, frame.current, cue.current];
      if (!box_ || !light || !ring) return;
      const { targets, press, waiting } = follow();
      const view = { width: window.innerWidth, height: window.innerHeight };
      const parts = waiting ? [] : targets.flatMap((t) => visible(t) ?? []);
      const whole = unite(parts.map(boxOf));
      if (!whole && !waiting && now - began < PATIENCE_MS) return;

      if (whole && !moved) {
        moved = true;
        if (!inView(whole, view)) parts[0].scrollIntoView({ block: whole.height > view.height * 0.5 ? "start" : "center", behavior: calm ? "auto" : "smooth" });
      }
      const onScreen = whole && whole.top < view.height && whole.top + whole.height > 0 ? whole : null;
      const size = { width: box_.offsetWidth, height: box_.offsetHeight };
      const travelled = calm || !from ? 1 : settle(Math.min(1, (now - began) / TRAVEL_MS));
      light.style.opacity = onScreen ? "1" : "0";
      if (onScreen) {
        lit.current = from ? mixBox(from, onScreen, travelled) : onScreen;
        put(light, lit.current, PAD);
      }
      // The card goes straight to its place, and is only shown once it is there.
      const { left, top } = placeCard(onScreen, size, view);
      box_.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      box_.style.opacity = "1";

      const button = press && !waiting ? visible(press) : undefined;
      if (button !== pressed) {
        pressed = button;
        if (button) ring.style.borderRadius = getComputedStyle(button).borderRadius;
      }
      ring.style.opacity = button && onScreen && travelled === 1 ? "1" : "0";
      if (button) put(ring, boxOf(button), 3);
    };
    running = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(running);
  }, [guide.at, wide, paused, waiting, calm]);

  // Whoever reads the page by ear or by keyboard follows the card from step to step.
  useEffect(() => {
    if (!paused) card.current?.focus({ preventScroll: true });
  }, [guide.at, paused, waiting]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") end(false);
    else if (waiting || event.altKey || event.ctrlKey || event.metaKey) return;
    else if (event.key === "ArrowRight") next();
    else if (event.key === "ArrowLeft") back();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  // The guide never holds the focus back, so it also closes when the focus is on the page behind it.
  const onEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || !step || paused) return;
    event.preventDefault();
    end(false);
  });
  useEffect(() => {
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, []);

  if (!step || paused) return null;
  const count = steps.length - guide.first;
  const nth = guide.at - guide.first + 1;
  return (
    <div data-guide-layer={step.id}>
      <div ref={frame} aria-hidden className="guide-light" style={{ opacity: 0 }} />
      <div ref={cue} aria-hidden key={`cue-${step.id}`} className="guide-cue" style={{ opacity: 0 }} />
      <div
        ref={card}
        role="dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        // Not `visibility`, because a hidden card could not take the focus.
        style={{ opacity: 0 }}
        className="fixed top-0 left-0 z-46 w-[min(22.5rem,calc(100vw-1.5rem))] rounded-xl border border-input bg-popover text-body outline-none lift"
      >
        <div key={waiting ? "waiting" : step.id} className="animate-in px-5 pt-4 fade-in-0 duration-240">
          <div className="flex items-start gap-2">
            <h2 id={`${id}-title`} className="mr-auto pt-0.5 text-lg leading-snug font-semibold tracking-tight text-balance text-foreground">
              {waiting ? "Reading the message" : step.title}
            </h2>
            <Button variant="ghost" size="icon" aria-label="Close the guide" onClick={() => end(false)} className="-mr-2 text-muted-foreground max-lg:size-11">
              <X aria-hidden />
            </Button>
          </div>
          <div id={`${id}-text`} className="mt-1.5 text-[0.9375rem] leading-relaxed">
            {waiting ? <p>The AI suggests. Then plain code looks up every quote, letter by letter.</p> : (
              <>
                {step.labels && (
                  <ul className="mb-2.5 space-y-1.5">
                    {MEANING.map(([status, means]) => (
                      <li key={status} className="grid grid-cols-[5.75rem_1fr] items-baseline gap-2">
                        <span><StatusBadge status={status} /></span>
                        <span>{means}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <p>{step.text}</p>
              </>
            )}
          </div>
        </div>
        <div className="mt-3 flex items-center gap-1 px-5 pb-4">
          <p className="mr-auto flex items-center gap-2.5 text-sm whitespace-nowrap text-muted-foreground tabular-nums">
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: count }, (_, i) => <span key={i} className={cn("h-1 w-3 rounded-full transition-colors duration-300", i < nth ? "bg-primary" : "bg-edge-lit")} />)}
            </span>
            <span><span className="sr-only">Step </span>{nth} of {count}</span>
          </p>
          {guide.at > guide.first && !waiting && (
            <Button variant="ghost" size="icon" aria-label="Back" aria-keyshortcuts="ArrowLeft" onClick={back} className="size-9 text-body max-lg:size-11"><ArrowLeft aria-hidden /></Button>
          )}
          {!waiting && (
            <Button data-guide-next aria-keyshortcuts="ArrowRight" onClick={next} className="h-9 px-3.5 font-semibold max-lg:h-11">
              {last && !step.next ? "Done" : ((step.next && nextLabel) ?? step.next ?? "Next")}
              {!(last && !step.next) && <ArrowRight aria-hidden />}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
