"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import type { RefObject } from "react";
import { GateReadout } from "@/components/gate-readout";
import { readClaim, type HeroPhrase } from "@/lib/landing/story";
import type { Motion, StageStatus } from "@/lib/three/stage";
import type { StoryControls } from "./story-canvas";
import { ThrowClaim } from "./throw-claim";

const CONTROL = {
  playing: { label: "Pause", icon: Pause },
  paused: { label: "Play", icon: Play },
  done: { label: "Replay", icon: RotateCcw },
} satisfies Record<Motion, unknown>;

/** What a screen reader says for the slider, in place of a number. */
export const placeName = (at: number) => (at < 0.12 ? "The message" : at < 0.92 ? "The check" : "The brief");

/** What the readout is about: one of the scene's own phrases, or a claim the visitor threw. */
export type Subject = { phrase: number } | { thrown: string };

const ICON_BUTTON = "grid size-11 shrink-0 place-items-center rounded-lg text-foreground transition-colors hover:bg-recessed";

/** Everything that steers the opening scene, in one strip under it: its timeline, its phrases, and a claim of your own. */
export function Steer({ status, motion, slider, controls, message, phrases, subject, onChoose, onThrow }: {
  status: StageStatus;
  motion: Motion;
  slider: RefObject<HTMLInputElement | null>;
  controls: RefObject<StoryControls | null>;
  message: string;
  phrases: HeroPhrase[];
  subject: Subject | null;
  onChoose: (phrase: number) => void;
  onThrow: (claim: string) => void;
}) {
  const live = status === "ready";
  const current = subject && "phrase" in subject ? subject.phrase : -1;
  const claim = subject && ("phrase" in subject ? phrases[subject.phrase].text : subject.thrown);
  const { label, icon: Icon } = CONTROL[motion];
  const step = (by: number) => {
    // Every phrase is only in its final place once the brief is finished.
    if (motion !== "done") controls.current?.seek(1, true);
    onChoose((Math.max(current, by > 0 ? -1 : 0) + by + phrases.length) % phrases.length);
  };

  return (
    <div data-steer data-guide="steer" className="page-grid relative items-end gap-y-4 pb-8 lg:pb-[clamp(0.75rem,2.4svh,1.75rem)]">
      <div className="col-span-12 lg:col-span-7">
        <div role="status" className="min-h-14 lg:min-h-12">
          {claim ? (
            <GateReadout inline claim={claim} reading={readClaim(message, claim)} length={message.length} />
          ) : (
            <span className="block max-w-[60ch] text-body">
              {live ? "Turn the glass, or choose a phrase in it to see what the check found." : "Step through the phrases to see what the check found."}
            </span>
          )}
        </div>
        <div className="mt-1 -ml-3 flex items-center">
          {live && (
            <>
              <button type="button" data-motion={motion} aria-label={`${label} animation`} onClick={() => controls.current?.toggle()} className={ICON_BUTTON}>
                <Icon aria-hidden className="size-4" />
              </button>
              <input
                ref={slider}
                type="range"
                min={0}
                max={1}
                step={0.005}
                defaultValue={0}
                aria-valuetext={placeName(0)}
                aria-label="Move through the scene, from the message to the brief"
                onChange={(e) => {
                  const at = Number(e.target.value);
                  e.target.style.setProperty("--at", String(at));
                  e.target.setAttribute("aria-valuetext", placeName(at));
                  controls.current?.seek(at);
                }}
                className="scrubber mx-1 block h-6 min-w-0 max-w-72 flex-1"
              />
            </>
          )}
          {([[-1, "Previous phrase", ChevronLeft], [1, "Next phrase", ChevronRight]] as const).map(([by, name, Arrow]) => (
            <button key={name} type="button" aria-label={name} onClick={() => step(by)} className={ICON_BUTTON}>
              <Arrow aria-hidden className="size-5" />
            </button>
          ))}
        </div>
      </div>
      <ThrowClaim onThrow={onThrow} className="col-span-12 lg:col-span-5" />
    </div>
  );
}
