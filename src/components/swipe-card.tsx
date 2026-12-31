"use client";

import { AnimatePresence, motion, useDragControls } from "motion/react";
import { useEffect, useEffectEvent, type PointerEvent, type ReactNode } from "react";
import { swiped } from "@/lib/client/swipe";

const SETTLE = { duration: 0.28, ease: [0.16, 1, 0.3, 1] } as const;
/** What a finger uses for itself. */
const OWN = "input, textarea, select, [contenteditable=true], [data-no-swipe]";

const slide = {
  enter: (way: number) => ({ opacity: 0, x: way * 28 }),
  rest: { opacity: 1, x: 0 },
  /** A card that was thrown goes on the way it was thrown. */
  leave: (way: number, now: { x?: string | number }) => {
    const at = Number(now.x) || 0;
    return { opacity: 0, x: Math.abs(at) > 24 ? at - way * 90 : way * -20, transition: { duration: 0.12 } };
  },
};

/** Put last inside a card, it runs once that card is there. Before that, the one that is leaving still holds every ref. */
export function OnArrival({ run }: { run: () => void }) {
  const arrive = useEffectEvent(run);
  useEffect(() => arrive(), []);
  return null;
}

/**
 * One card of several. It comes in from the side it is on, so going back looks like going back. On a touch screen it
 * can also be swiped: it follows the finger, holds back where there is no card, and a quick flick is enough.
 */
export function SwipeCard({ id, way, onSwipe, back, next, children }: {
  id: string;
  /** 1 when the reader is going on, -1 when they are going back. */
  way: 1 | -1;
  onSwipe: (way: 1 | -1) => void;
  /** Whether there is a card on that side to swipe to. */
  back: boolean;
  next: boolean;
  children: ReactNode;
}) {
  const controls = useDragControls();
  const start = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" && !(event.target as HTMLElement).closest(OWN)) controls.start(event);
  };
  return (
    <AnimatePresence mode="wait" initial={false} custom={way}>
      <motion.div
        key={id}
        custom={way}
        variants={slide}
        initial="enter"
        animate="rest"
        exit="leave"
        transition={SETTLE}
        drag="x"
        dragListener={false}
        dragControls={controls}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: next ? 0.55 : 0.12, right: back ? 0.55 : 0.12 }}
        dragMomentum={false}
        onPointerDown={start}
        onDragEnd={(_, { offset, velocity }) => {
          const to = swiped({ offset: offset.x, velocity: velocity.x, width: window.innerWidth });
          if (to === 1 && next) onSwipe(1);
          if (to === -1 && back) onSwipe(-1);
        }}
        className="touch-pan-y touch-pinch-zoom"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
