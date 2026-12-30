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

        gsap.fromTo("[data-progress]", { scaleX: 0 }, {
          scaleX: 1, ease: "none", scrollTrigger: { trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.2 },
        });

        // The scroll itself strikes out each guess and shears it loose, while the real quotes lock into the brief.
        for (const row of all<HTMLElement>("[data-diff-row]")) {
          const marks = all<HTMLElement>(`[data-row="${row.dataset.diffRow}"]`);
          const inRow = gsap.utils.selector(row);
          const story = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: { trigger: row, start: "top 84%", end: "top 48%", scrub: 0.4 },
          });
          story
            .fromTo(inRow("[data-strike]"), { backgroundSize: "0% 1px" }, { backgroundSize: "100% 1px", duration: 0.5 }, 0)
            .fromTo(inRow("[data-guess]"), { x: 0, skewX: 0, opacity: 1 }, { x: -10, skewX: 9, opacity: 0.8, duration: 0.3, ease: "power2.in" }, 0.5);
          const locks = inRow("[data-lock]");
          if (locks.length > 0) {
            story
              .fromTo(locks, { opacity: 0.2 }, { opacity: 1, duration: 0.5, stagger: 0.08, ease: "power3.out" }, 0.25)
              .fromTo(inRow("[data-tick=open]"), { x: -10 }, { x: 0, duration: 0.25, ease: "power2.in" }, 0.65)
              .fromTo(inRow("[data-tick=close]"), { x: 10 }, { x: 0, duration: 0.25, ease: "power2.in" }, 0.65);
          }
          ScrollTrigger.create({
            trigger: row,
            start: "top 60%",
            end: "bottom 60%",
            onToggle: ({ isActive }) => marks.forEach((mark) => mark.classList.toggle("evidence-active", isActive)),
          });
        }

        // The screenshot lies back like a page on a desk, and stands up as the reader gets to it.
        gsap.fromTo("[data-tilt-face]", { rotateX: 26, scale: 0.93 }, {
          rotateX: 0, scale: 1, ease: "none", scrollTrigger: { trigger: "[data-tilt]", start: "top bottom", end: "top 34%", scrub: 0.4 },
        });

        for (const title of all("[data-rise]")) {
          gsap.from(title, {
            clipPath: "inset(0% 0% 100% 0%)", y: 28, duration: 0.9, ease: "expo.out", clearProps: "clipPath,transform",
            scrollTrigger: { trigger: title, start: "top 90%", once: true },
          });
        }
        for (const diagram of all("[data-diagram]")) {
          gsap.from(diagram.querySelectorAll("path"), {
            strokeDashoffset: 1, duration: 0.7, stagger: 0.09, ease: "power2.inOut",
            scrollTrigger: { trigger: diagram, start: "top 86%", once: true },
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

  return (
    <div ref={root}>
      {/* How far down the page the reader is. Without motion it is not there at all. */}
      <div aria-hidden data-progress className="fixed inset-x-0 top-0 z-30 h-px origin-left bg-primary" style={{ transform: "scaleX(0)" }} />
      {children}
    </div>
  );
}
