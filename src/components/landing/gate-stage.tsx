"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import { useInView } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import { GateReadout } from "@/components/gate-readout";
import { useCalm, useGraphics } from "@/lib/client/media";
import { useTurn } from "@/lib/client/turns";
import { heroPhrases, readClaim, type StoryRow } from "@/lib/landing/story";
import type { Motion, StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";
import type { GateControls } from "./gate-scene";
import { StageFallback } from "./stage-fallback";
import { ThrowClaim } from "./throw-claim";

const GateScene = dynamic(() => import("./gate-scene").then((m) => m.GateScene), { ssr: false });

const CONTROL = {
  playing: { label: "Pause", icon: Pause },
  paused: { label: "Play", icon: Play },
  done: { label: "Replay", icon: RotateCcw },
} satisfies Record<Motion, unknown>;

/** The three states of the scene, and where each sits on the timeline. */
const MODES = [
  { name: "The Message", at: 0 },
  { name: "The Check", at: 0.37 },
  { name: "The Brief", at: 1 },
];
const modeAt = (at: number) => (at < 0.2 ? 0 : at < 0.9 ? 1 : 2);

/** Written straight to the slider: sixty renders a second would be wasted on one moving thumb. */
function mark(input: HTMLInputElement, at: number) {
  input.style.setProperty("--at", String(at));
  input.setAttribute("aria-valuetext", MODES[modeAt(at)].name);
}

/** What the readout under the scene is about: one of the scene's own phrases, or a claim the visitor threw. */
type Subject = { phrase: number } | { thrown: string };

/** The 3D gate over its still picture. The picture shows until the first frame is drawn, or for good without WebGL. */
export function GateStage({ message, rows, invented }: { message: string; rows: StoryRow[]; invented: string[] }) {
  const calm = useCalm();
  const able = useGraphics();
  const place = useRef<HTMLDivElement>(null);
  const turn = useTurn("gate", useInView(place, { initial: true }));
  const [status, setStatus] = useState<StageStatus>("loading");
  const [motion, setMotion] = useState<Motion>("playing");
  const [mode, setMode] = useState(0);
  const [subject, setSubject] = useState<Subject | null>(null);
  const controls = useRef<GateControls | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const phrases = useMemo(() => heroPhrases(rows, invented), [rows, invented]);
  const shown = calm ? "static" : able === false ? "unavailable" : status;
  const live = shown === "ready";

  const takeControls = useCallback((next: GateControls | null) => {
    controls.current = next;
    // A scene that is built again starts from the message, with nothing chosen in it.
    if (!next) setSubject(null);
  }, []);
  const follow = useCallback((at: number) => {
    setMode(modeAt(at));
    const input = slider.current;
    if (!input || input.matches(":active")) return;
    input.value = String(at);
    mark(input, at);
  }, []);
  const choose = useCallback((phrase: number) => {
    setSubject({ phrase });
    controls.current?.focus(phrase);
  }, []);

  const current = subject && "phrase" in subject ? subject.phrase : -1;
  const claim = subject && ("phrase" in subject ? phrases[subject.phrase].text : subject.thrown);
  const step = (by: number) => {
    // Every phrase is only in its final place once the brief is finished.
    if (motion !== "done") controls.current?.seek(1, true);
    choose((Math.max(current, by > 0 ? -1 : 0) + by + phrases.length) % phrases.length);
  };
  const throwClaim = (sent: string) => {
    setSubject({ thrown: sent });
    controls.current?.focus(null);
    controls.current?.throwClaim(sent, readClaim(message, sent).verdict);
  };

  return (
    <div className="flex flex-1 flex-col">
      {/* The scene runs from edge to edge of the window. Everything that steers it is in the strip below. */}
      <div ref={place} data-webgl={shown} className="relative min-h-[34rem] flex-1 max-sm:min-h-[30rem] lg:mt-2 lg:min-h-[17.5rem]">
        {calm === false && able && turn && (
          <div className={cn("absolute inset-0 transition-opacity duration-700", live ? "opacity-100" : "invisible opacity-0")}>
            <GateScene
              message={message}
              rows={rows}
              invented={invented}
              onStatus={setStatus}
              onMotion={setMotion}
              onProgress={follow}
              onPick={choose}
              onControls={takeControls}
            />
          </div>
        )}
        <div className={cn("h-full transition-opacity duration-500 sm:absolute sm:inset-0", live && "pointer-events-none opacity-0")}>
          <StageFallback message={message} rows={rows} chosen={phrases[current]?.from} />
        </div>
      </div>

      <div className="page-grid relative items-start gap-y-5 pb-8 lg:pt-1 lg:pb-[clamp(0.75rem,2.4svh,1.75rem)]">
        <Timeline status={shown} motion={motion} mode={mode} slider={slider} controls={controls} />
        <div className="col-span-12 flex min-h-24 items-start gap-2 max-lg:-order-1 max-lg:border-y max-lg:py-3 lg:col-span-4 lg:min-h-[8.5rem] xl:min-h-[6.25rem]">
          <p role="status" className="min-w-0 flex-1 lg:pt-1.5">
            {claim ? (
              <GateReadout inline claim={claim} reading={readClaim(message, claim)} length={message.length} />
            ) : (
              <span className="text-body">
                {live ? "Point at a phrase, or step through them, to see what the check found." : "Step through the phrases to see what the check found."}
              </span>
            )}
          </p>
          <div className="-mr-2 flex shrink-0 lg:order-first lg:mr-0 lg:-ml-2">
            {([[-1, "Previous phrase", ChevronLeft], [1, "Next phrase", ChevronRight]] as const).map(([by, label, Icon]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                onClick={() => step(by)}
                className="grid size-11 place-items-center rounded-lg text-body transition-colors hover:bg-recessed hover:text-foreground"
              >
                <Icon aria-hidden className="size-5" />
              </button>
            ))}
          </div>
        </div>
        <ThrowClaim onThrow={throwClaim} className="col-span-12 lg:col-span-4" />
      </div>
    </div>
  );
}

function Timeline({ status, motion, mode, slider, controls }: {
  status: StageStatus;
  motion: Motion;
  mode: number;
  slider: React.RefObject<HTMLInputElement | null>;
  controls: React.RefObject<GateControls | null>;
}) {
  const { label, icon: Icon } = CONTROL[motion];
  return (
    <div className={cn("col-span-12 transition-opacity duration-500 lg:col-span-4", status === "loading" && "invisible opacity-0", (status === "static" || status === "unavailable") && "hidden")}>
      <div role="group" aria-label="Stage of the scene" className="flex justify-between pl-14 lg:max-xl:pl-0">
        {MODES.map(({ name, at }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={mode === i}
            onClick={() => controls.current?.seek(at, true)}
            className="min-h-8 rounded-sm text-[0.8125rem] lg:max-xl:text-xs leading-tight whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-pressed:text-foreground max-lg:min-h-11"
          >
            {name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-motion={motion}
          aria-label={`${label} animation`}
          onClick={() => controls.current?.toggle()}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-foreground transition-colors hover:bg-recessed"
        >
          <Icon aria-hidden className="size-4" />
        </button>
        <input
          ref={slider}
          type="range"
          min={0}
          max={1}
          step={0.005}
          defaultValue={0}
          aria-valuetext={MODES[0].name}
          aria-label="Move through the scene, from the message to the brief"
          onChange={(e) => {
            const at = Number(e.target.value);
            mark(e.target, at);
            controls.current?.seek(at);
          }}
          className="scrubber block h-6 min-w-0 flex-1"
        />
      </div>
    </div>
  );
}
