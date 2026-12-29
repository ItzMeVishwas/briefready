"use client";

import { useEffect } from "react";

const PULL = 5;

/**
 * One listener for every surface that answers the pointer. A lit surface learns where the pointer is and
 * draws a hairline highlight there. A magnetic one leans a few pixels towards it. Mouse only.
 */
export function PointerLight() {
  useEffect(() => {
    let frame = 0;
    let at: PointerEvent | null = null;
    let pulled: HTMLElement | null = null;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

    const release = () => {
      pulled?.style.removeProperty("translate");
      pulled = null;
    };
    const draw = () => {
      frame = 0;
      if (!at || !(at.target instanceof Element)) return;
      const { clientX, clientY } = at;
      // Read every box first and write afterwards, so the browser lays the page out once.
      const lit: Array<[HTMLElement, DOMRect]> = [];
      for (let el: Element | null = at.target.closest(".lit"); el; el = el.parentElement?.closest(".lit") ?? null) {
        const surface = el.querySelector<HTMLElement>(":scope > .slab") ?? (el as HTMLElement);
        lit.push([surface, surface.getBoundingClientRect()]);
      }
      const magnet = calm.matches ? null : at.target.closest<HTMLElement>(".magnetic");
      const box = magnet?.getBoundingClientRect();
      for (const [surface, { left, top }] of lit) {
        surface.style.setProperty("--mx", `${clientX - left}px`);
        surface.style.setProperty("--my", `${clientY - top}px`);
      }
      if (magnet !== pulled) release();
      if (magnet && box) {
        pulled = magnet;
        const lean = (n: number, size: number) => (Math.max(-1, Math.min(1, n / (size / 2))) * PULL).toFixed(1);
        magnet.style.translate = `${lean(clientX - (box.left + box.width / 2), box.width)}px ${lean(clientY - (box.top + box.height / 2), box.height)}px`;
      }
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      at = event;
      frame ||= requestAnimationFrame(draw);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", release);
    return () => {
      cancelAnimationFrame(frame);
      release();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", release);
    };
  }, []);
  return null;
}
