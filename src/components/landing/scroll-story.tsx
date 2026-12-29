"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * Scroll choreography for the landing page. The page is complete without it: every tween starts
 * from a hidden state it sets itself, so with no script or with reduced motion nothing is missing.
 * useGSAP reverts all of it when the page is left or hidden.
 */
export function ScrollStory({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const all = <T extends Element>(selector: string) => gsap.utils.toArray<T>(selector);

        // Each guess is struck out by the scroll itself, while its proof lights up in the message.
        for (const row of all<HTMLElement>("[data-diff-row]")) {
          const marks = all<HTMLElement>(`[data-row="${row.dataset.diffRow}"]`);
          gsap.fromTo(
            row.querySelector("[data-strike]"),
            { backgroundSize: "0% 1px" },
            { backgroundSize: "100% 1px", ease: "none", scrollTrigger: { trigger: row, start: "top 82%", end: "top 52%", scrub: 0.4 } },
          );
          ScrollTrigger.create({
            trigger: row,
            start: "top 60%",
            end: "bottom 60%",
            onToggle: ({ isActive }) => marks.forEach((mark) => mark.classList.toggle("evidence-active", isActive)),
          });
        }

        for (const ruler of all("[data-ruler]")) {
          gsap.from(ruler, {
            clipPath: "inset(-20% 100% -20% 0%)", duration: 1.1, ease: "power3.out",
            scrollTrigger: { trigger: ruler, start: "top 88%", once: true },
          });
        }
        gsap.from("[data-offset-map] path", {
          scaleY: 0, transformOrigin: "50% 0%", duration: 0.7, stagger: 0.14, ease: "expo.out",
          scrollTrigger: { trigger: "[data-offset-map]", start: "top 80%", once: true },
        });
        gsap.from("[data-rank]", {
          scaleX: 0, transformOrigin: "0% 50%", duration: 0.7, stagger: 0.12, ease: "expo.out",
          scrollTrigger: { trigger: "[data-rank]", start: "top 88%", once: true },
        });
        return () => all("mark.evidence-active").forEach((mark) => mark.classList.remove("evidence-active"));
      });
      // Text reflows when the web fonts arrive, which moves every trigger.
      void document.fonts.ready.then(() => ScrollTrigger.refresh());
    },
    { scope: root },
  );

  return <div ref={root}>{children}</div>;
}
