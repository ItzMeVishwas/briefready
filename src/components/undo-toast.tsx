"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { swiped } from "@/lib/client/swipe";

/**
 * Offers back what was just taken away. The hairline shows the time left, and waits while the toast is pointed
 * at or holds the focus. Without motion there is no hairline, so it stays until it is dismissed.
 */
export function UndoToast({ text, button, seconds, calm, onUndo, onDismiss }: {
  text: string;
  button: string;
  /** Long enough to read, think and reach the button. */
  seconds: number;
  calm: boolean;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  /** A throw may start on a button. Letting go is then no press on it. */
  const thrown = useRef(false);
  return (
    // It can be thrown off the screen to either side, as a phone's own messages can.
    <motion.div
      role="status"
      data-toast
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      drag="x"
      dragSnapToOrigin
      dragElastic={0.8}
      onPointerDown={() => { thrown.current = false; }}
      onDragStart={() => { thrown.current = true; }}
      onClickCapture={(event) => thrown.current && event.detail > 0 && event.stopPropagation()}
      onDragEnd={(_, { offset, velocity }) => swiped({ offset: offset.x, velocity: velocity.x, width: window.innerWidth }) !== 0 && onDismiss()}
      className="group/toast fixed inset-x-3 bottom-18 z-30 mx-auto flex w-fit items-center gap-1 overflow-hidden rounded-lg border border-input bg-popover py-1.5 pr-1.5 pl-4 text-foreground lift"
    >
      {text}
      <Button variant="ghost" onClick={onUndo} className="h-9 px-2 text-primary max-lg:h-11">{button}</Button>
      <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={onDismiss} className="max-lg:size-11">
        <X aria-hidden />
      </Button>
      {!calm && (
        <span
          aria-hidden
          data-countdown
          onAnimationEnd={onDismiss}
          style={{ animationDuration: `${seconds}s` }}
          className="countdown absolute inset-x-0 bottom-0 h-0.5 bg-primary group-focus-within/toast:[animation-play-state:paused] group-hover/toast:[animation-play-state:paused]"
        />
      )}
    </motion.div>
  );
}
