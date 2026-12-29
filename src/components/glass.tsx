"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";

/**
 * The glass behind a panel. It is a sibling of the panel's content, not its parent, so the
 * evidence tether can pass between the glass and the words.
 */
export function Glass({ className }: { className?: string }) {
  return (
    <span aria-hidden data-glass className={cn("glass", className)}>
      <span className="glass-light" />
      <span className="glass-fill" />
    </span>
  );
}

/** Slow light behind the workspace, and one pointer listener that lights every glass panel. */
export function Atmosphere() {
  useEffect(() => {
    let frame = 0;
    let pointer: PointerEvent | null = null;

    const light = () => {
      frame = 0;
      const panels = Array.from(document.querySelectorAll<HTMLElement>("[data-glass]"));
      const boxes = panels.map((p) => p.getBoundingClientRect());
      panels.forEach((panel, i) => {
        const box = boxes[i];
        const near =
          pointer !== null &&
          pointer.clientX > box.left - 260 && pointer.clientX < box.right + 260 &&
          pointer.clientY > box.top - 260 && pointer.clientY < box.bottom + 260;
        panel.toggleAttribute("data-lit", near);
        if (!near || !pointer) return;
        const spot = panel.firstElementChild as HTMLElement;
        spot.style.transform = `translate3d(${pointer.clientX - box.left}px, ${pointer.clientY - box.top}px, 0)`;
      });
    };
    const schedule = (next: PointerEvent | null) => {
      pointer = next;
      frame ||= requestAnimationFrame(light);
    };
    const move = (e: PointerEvent) => e.pointerType === "mouse" && schedule(e);
    const leave = () => schedule(null);

    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="aurora -top-1/3 -left-[10%] size-[60vmax] bg-[radial-gradient(closest-side,rgb(99_102_241/0.34),transparent)]" />
      <div className="aurora -right-[12%] top-[8%] size-[52vmax] bg-[radial-gradient(closest-side,rgb(56_189_248/0.22),transparent)] [animation-delay:-19s] [animation-duration:64s]" />
      <div className="aurora -bottom-1/3 left-[24%] size-[46vmax] bg-[radial-gradient(closest-side,rgb(52_211_153/0.13),transparent)] [animation-delay:-37s] [animation-duration:76s]" />
      <div className="grain absolute inset-0" />
    </div>
  );
}
