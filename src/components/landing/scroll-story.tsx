"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { whenIdle } from "@/lib/client/idle";

/**
 * Scroll choreography for the landing page. The page is complete without it, so it is fetched once the page is up:
 * with no script, or with reduced motion, nothing is missing. All of it is undone when the page is left or hidden.
 */
export function ScrollStory({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let undo: (() => void) | undefined;
    let left = false;
    const cancel = whenIdle(() => {
      void import("@/lib/landing/choreography").then(({ choreograph }) => {
        if (!left && root.current) undo = choreograph(root.current);
      });
    });
    return () => {
      left = true;
      cancel();
      undo?.();
    };
  }, []);

  return (
    <div ref={root}>
      {/* How far down the page the reader is. Without motion it is not there at all. */}
      <div aria-hidden data-progress className="fixed inset-x-0 top-0 z-50 h-px origin-left bg-primary" style={{ transform: "scaleX(0)" }} />
      {children}
    </div>
  );
}
