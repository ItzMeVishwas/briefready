"use client";

import { MoveHorizontal } from "lucide-react";
import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/segmented";
import { Deck } from "./deck";

/** Screenshots of the salon sample in `public/tour`, one pair per step and theme, for a wide window and for a phone. */
const STEPS = [
  { id: "review", content: "Review", line: "Every item sits next to the words it came from.", alt: "The workspace. The client’s message is on the left, and a seven-part review with a status for each item is on the right.", look: [24, 24] },
  { id: "decide", content: "Decide", line: "Open points come one at a time: ask, answer, or take the words as written.", alt: "One open point on screen, with the client’s words lit in the message and three numbered choices.", look: [74, 26] },
  { id: "brief", content: "Brief", line: "Proven lines carry their place in the message. The rest reads “To be confirmed”.", alt: "The project brief, with the character positions of the proof beside each confirmed line.", look: [66, 30] },
  { id: "reply", content: "Reply", line: "Your questions become one message. You decide when to send it.", alt: "The questions for the client on the left, and the finished email on the right.", look: [84, 40] },
  { id: "answer", content: "Answer", line: "What your client sees: one question at a time, and a hint when an answer is too vague.", alt: "The page the client opens. One question with an answer box and a hint, beside the brief as seven slabs.", look: [22, 46] },
] as const;
type StepId = (typeof STEPS)[number]["id"];

const TITLE = "The whole job on one screen.";

const SIZES = [
  { name: "wide", width: 1440, height: 900, className: "max-sm:hidden", sizes: "(max-width: 80rem) 94vw, 76rem" },
  { name: "phone", width: 390, height: 780, className: "sm:hidden", sizes: "92vw" },
];

export function Tour() {
  const [id, setId] = useState<StepId>("review");
  /** How far across the dark theme reaches, in percent. */
  const [cut, setCut] = useState(58);
  const step = STEPS.find((s) => s.id === id)!;

  return (
    <section aria-label={TITLE} className="wide-sheet z-10 -mt-8 pinned:-mt-[100svh]">
      <Deck shots={STEPS} title={TITLE} className="hidden pinned:block" />
      <div className="page-grid items-end overflow-x-clip py-24 lg:py-32 pinned:hidden">
        <h2 data-rise className="display col-span-12 text-[clamp(2rem,4.4vw,3.75rem)] lg:col-span-9">{TITLE}</h2>
        <div className="col-span-12 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented name="tour" label="Step" options={STEPS} value={id} onChange={setId} className="max-sm:w-full" />
          <p aria-live="polite" className="max-w-[60ch] text-base leading-relaxed text-body">{step.line}</p>
        </div>

        <figure data-tilt className="col-span-12 mt-8 perspective-[1500px]">
          <div data-tilt-face className="lift relative origin-top overflow-clip rounded-xl border border-sheet-edge" style={{ "--cut": `${cut}%` } as CSSProperties}>
            {(["dark", "light"] as const).map((theme) => (
              <div key={theme} className={theme === "light" ? "absolute inset-0 [clip-path:inset(0_0_0_var(--cut))]" : undefined}>
                {SIZES.map(({ name, className, ...size }) => (
                  <Image key={name} src={`/tour/${id}-${theme}-${name}.webp`} alt={theme === "dark" ? step.alt : ""} {...size} className={`block h-auto w-full ${className}`} />
                ))}
              </div>
            ))}
            <input
              type="range"
              min={0}
              max={100}
              value={cut}
              onChange={(e) => setCut(Number(e.target.value))}
              aria-label="Compare the dark theme with the light one"
              aria-valuetext={`${cut}% dark`}
              className="peer absolute inset-0 z-10 size-full cursor-ew-resize touch-pan-y appearance-none opacity-0"
            />
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-(--cut) w-0.5 -translate-x-1/2 bg-primary" />
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-(--cut) grid size-10 -translate-1/2 place-items-center rounded-full bg-primary text-primary-foreground outline-offset-3 outline-ring peer-focus-visible:outline-2">
              <MoveHorizontal className="size-5" />
            </span>
          </div>
          <figcaption className="mt-4 text-body">Real screenshots of the salon sample, answered live. Drag across to change the theme.</figcaption>
        </figure>
      </div>
    </section>
  );
}
