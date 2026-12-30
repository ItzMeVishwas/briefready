"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { pull } from "@/lib/client/swipe";
import { cn } from "@/lib/utils";
import { SPLIT, splitAfterKey, splitAt } from "@/lib/workspace/split";

const KEY = "briefready:split";

function savedSplit(): number {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return saved >= SPLIT.min && saved <= SPLIT.max ? saved : SPLIT.start;
  } catch {
    return SPLIT.start;
  }
}

/**
 * The client's message on the left and the work on the right, with a divider the user can move. On a phone the two
 * lie on top of each other and the tabs choose between them.
 */
export function Bench({ stage, message, work, reading, hidden, busy, children }: {
  stage: RefObject<HTMLDivElement | null>;
  message: ReactNode;
  work: ReactNode;
  /** On a phone, whether the message is the side on screen. The other is taken out, so nothing moves when they swap. */
  reading: boolean;
  /** The message has been put away, so the work has the whole width. */
  hidden: boolean;
  busy: boolean;
  /** Drawn over both sides. */
  children?: ReactNode;
}) {
  const [split, setSplit] = useState(savedSplit);
  const [dragging, setDragging] = useState(false);
  const latest = useRef(split);

  const keep = (next: number) => {
    latest.current = next;
    setSplit(next);
    try {
      localStorage.setItem(KEY, String(next));
    } catch {
      // Storage is blocked. The divider still moves, for this visit.
    }
  };
  /** While it is dragged, the width goes straight to the page. React hears about it once, at the end. */
  const drag = (event: PointerEvent) => {
    const root = stage.current;
    if (!dragging || !root) return;
    const box = root.getBoundingClientRect();
    latest.current = splitAt(event.clientX, box);
    // Past its end it gives a little and holds, so the hand feels where the end is.
    const past = event.clientX - (box.left + (box.width * latest.current) / 100);
    root.style.setProperty("--split", `calc(${latest.current}% + ${pull(past).toFixed(1)}px)`);
  };
  const drop = () => {
    if (!dragging) return;
    setDragging(false);
    // React may think this is what the page already has, and leave the stretched width there.
    stage.current?.style.setProperty("--split", `${latest.current}%`);
    keep(latest.current);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const next = splitAfterKey(split, event.key);
    if (next === null) return;
    event.preventDefault();
    keep(next);
  };

  return (
    <div
      ref={stage}
      tabIndex={-1}
      role="group"
      aria-label="Review"
      aria-busy={busy}
      data-message={hidden ? "hidden" : "shown"}
      data-dragging={dragging || undefined}
      style={{ "--split": `${split}%` } as CSSProperties}
      className="bench relative isolate flex-1 px-3 pb-3 outline-none lg:pl-2"
    >
      {children}
      <div inert={hidden} className={cn("min-h-0 min-w-0", hidden && "lg:invisible", !reading && "max-lg:hidden")}>{message}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Width of the original message"
        aria-valuemin={SPLIT.min}
        aria-valuemax={SPLIT.max}
        aria-valuenow={Math.round(split)}
        tabIndex={hidden ? -1 : 0}
        title="Drag to resize. Double-click to reset"
        onKeyDown={onKeyDown}
        onDoubleClick={() => keep(SPLIT.start)}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          setDragging(true);
        }}
        onPointerMove={drag}
        onPointerUp={drop}
        onPointerCancel={drop}
        className={cn("group/divider relative z-3 hidden cursor-col-resize touch-none place-items-center rounded-md outline-offset-0 lg:grid", hidden && "lg:invisible")}
      >
        <span aria-hidden className={cn("h-12 w-1 rounded-full transition-[height,background-color] duration-200 group-hover/divider:h-20 group-hover/divider:bg-primary group-focus-visible/divider:h-20 group-focus-visible/divider:bg-primary", dragging ? "h-20 bg-primary" : "bg-edge-lit")} />
      </div>
      <div className={cn("min-h-0 min-w-0", reading && "max-lg:hidden")}>{work}</div>
    </div>
  );
}
