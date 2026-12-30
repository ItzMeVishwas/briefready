"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef, type RefObject } from "react";
import type { SegmentKind } from "@/lib/workspace/segments";
import { anchorY, tetherPath } from "@/lib/workspace/tether";

export type TetherKind = Exclude<SegmentKind, "vague">;
const COLOR: Record<TetherKind, string> = { confirmed: "var(--confirmed)", unclear: "var(--unclear)", excluded: "var(--missing)" };

/** Longer than anything takes to slide in. */
const SETTLED_MS = 900;

interface Props {
  itemId: string;
  kind: TetherKind;
  /** The element holding both sides. The tether is drawn in its coordinates. */
  stage: RefObject<HTMLElement | null>;
}

/**
 * A line of light from the client's exact words to what they prove: a review item, a line of the brief or a
 * question, whichever is on screen. It is drawn under the text, so it never covers a word. Positions are written straight to the SVG: going
 * through React state would trail one frame behind scrolling.
 */
export function EvidenceTether({ itemId, kind, stage }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const calm = useReducedMotion();
  const color = COLOR[kind];

  useLayoutEffect(() => {
    const root = stage.current;
    const layer = svg.current;
    if (!root || !layer) return;

    const place = () => {
      const quote = Array.from(
        root.querySelectorAll<HTMLElement>(`[data-review-item="${itemId}"] [data-quote], [data-citation="${itemId}"], [data-asks~="${itemId}"]`),
      ).find((end) => end.getClientRects().length > 0);
      const row = quote?.closest<HTMLElement>("[data-review-item], [data-tether-row]");
      const mark = Array.from(root.querySelectorAll<HTMLElement>(`[data-items~="${itemId}"]`)).at(-1);
      const words = mark && Array.from(mark.getClientRects()).at(-1);
      const messagePane = mark?.closest("[data-pane-body]")?.getBoundingClientRect();
      const reviewPane = row?.closest("[data-pane-body]")?.getBoundingClientRect();
      const origin = root.getBoundingClientRect();
      const item = row?.getBoundingClientRect();
      const proof = quote?.getBoundingClientRect();
      if (!words?.width || !messagePane || !reviewPane || !item || !proof?.width || item.left <= words.right) {
        layer.style.visibility = "hidden";
        return;
      }
      // From just under the words, so the line runs between two lines of text and never looks like a strikethrough.
      const start = anchorY({ top: words.bottom, bottom: words.bottom + 6 }, messagePane);
      // A question can run over several lines, and the line of light meets the first.
      const end = anchorY({ top: proof.top, bottom: Math.min(proof.bottom, proof.top + 34) }, reviewPane);
      const from = { x: words.right + 5 - origin.left, y: start.y - origin.top };
      const to = { x: item.left - 5 - origin.left, y: end.y - origin.top };
      layer.style.visibility = end.visible ? "visible" : "hidden";
      layer.querySelectorAll("[data-line]").forEach((line) => line.setAttribute("d", tetherPath(from, to)));
      layer.querySelector("[data-from]")?.setAttribute("transform", `translate(${from.x} ${from.y})`);
      layer.querySelector("[data-from]")?.setAttribute("opacity", start.visible ? "1" : "0");
      layer.querySelector("[data-to]")?.setAttribute("transform", `translate(${to.x} ${to.y})`);
    };

    // An open point slides into place, and nothing reports that, so the line follows until it has arrived.
    const began = performance.now();
    let frame = 0;
    const follow = () => {
      place();
      if (performance.now() - began < SETTLED_MS) frame = requestAnimationFrame(follow);
    };
    follow();
    const resized = new ResizeObserver(place);
    resized.observe(root);
    // The divider moves both sides without changing the size of the whole.
    root.querySelectorAll("[data-pane-body]").forEach((body) => resized.observe(body));
    const changed = new MutationObserver(place);
    changed.observe(root, { subtree: true, childList: true, characterData: true });
    root.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      changed.disconnect();
      root.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }, [itemId, kind, stage]);

  const mask = `tether-${itemId}`;
  return (
    <svg ref={svg} aria-hidden data-tether={kind} className="pointer-events-none absolute inset-0 z-1 size-full max-lg:hidden">
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <motion.path
          data-line
          fill="none"
          stroke="#fff"
          strokeWidth={24}
          initial={calm ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
        />
      </mask>
      <g mask={`url(#${mask})`} fill="none" stroke={color} strokeLinecap="round" className={kind === "excluded" ? "tether-excluded" : undefined}>
        <path data-line strokeWidth={12} strokeOpacity={0.1} />
        <path data-line strokeWidth={5} strokeOpacity={0.2} />
        <path
          data-line
          strokeWidth={2}
          strokeDasharray={kind === "unclear" ? "8 6" : undefined}
          className={kind === "unclear" ? "tether-unclear" : undefined}
        />
        {kind === "confirmed" && !calm && (
          <path data-line pathLength={100} strokeWidth={3} stroke="var(--glint)" strokeDasharray="8 100" className="tether-confirmed" />
        )}
        {/* One pulse as the two ends lock together, from the client's words to the item they prove. */}
        {!calm && (
          <motion.path
            data-line
            data-pulse
            pathLength={100}
            strokeWidth={4}
            stroke="var(--foreground)"
            strokeDasharray="16 200"
            initial={{ strokeDashoffset: 16 }}
            animate={{ strokeDashoffset: -100 }}
            transition={{ delay: 0.16, duration: 0.5, ease: [0.45, 0, 0.3, 1] }}
          />
        )}
      </g>
      <g data-from>
        <circle r={4} fill="var(--background)" stroke={color} strokeWidth={2} />
      </g>
      <g data-to>
        {!calm && (
          <motion.circle
            r={5}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: [0.6, 1, 2.8], opacity: [0, 0.9, 0] }}
            transition={{ delay: 0.5, duration: 0.55, ease: "easeOut" }}
          />
        )}
        {kind === "excluded" ? (
          <path
            d="M0 -8 L7 -5 V0 C7 4.500 4 7 0 8.500 C-4 7 -7 4.500 -7 0 V-5 Z M-2.500 -2.500 L2.500 2.500 M2.500 -2.500 L-2.500 2.500"
            fill="var(--missing-surface)"
            stroke={color}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <circle r={3} fill={color} />
        )}
      </g>
    </svg>
  );
}
