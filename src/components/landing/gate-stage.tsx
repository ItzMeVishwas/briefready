"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import { GateReadout } from "@/components/gate-readout";
import { useCalm } from "@/lib/client/media";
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
  { name: "Raw Message", at: 0 },
  { name: "Deterministic Gate", at: 0.37 },
  { name: "Verified Scope", at: 1 },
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
  const [status, setStatus] = useState<StageStatus>("loading");
  const [motion, setMotion] = useState<Motion>("playing");
  const [mode, setMode] = useState(0);
  const [subject, setSubject] = useState<Subject | null>(null);
  const controls = useRef<GateControls | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const phrases = useMemo(() => heroPhrases(rows, invented), [rows, invented]);
  const shown = calm ? "static" : status;
  const live = shown === "ready";

  const takeControls = useCallback((next: GateControls | null) => {
    controls.current = next;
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
    <div className="page-grid flex-1 gap-y-5 pt-6 pb-8 lg:pb-6">
      <div data-webgl={shown} className="relative col-span-12 min-h-[34rem] max-sm:min-h-[30rem] lg:col-span-8 lg:min-h-[27rem]">
        {calm === false && (
          <div className={cn("absolute inset-0 transition-opacity duration-700 max-lg:-inset-x-[clamp(1.25rem,4vw,3rem)] lg:-left-6", live ? "opacity-100" : "invisible opacity-0")}>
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

      <div className="col-span-12 flex flex-col gap-5 self-center lg:col-span-4 lg:pl-6">
        <Timeline status={shown} motion={motion} mode={mode} slider={slider} controls={controls} />
        <div className="flex min-h-32 items-start gap-3 border-y py-3 max-lg:-order-1">
          <p role="status" className="min-w-0 flex-1 self-center">
            {claim ? (
              <GateReadout claim={claim} reading={readClaim(message, claim)} length={message.length} />
            ) : (
              <span className="text-body">
                {live ? "Point at any phrase to see what the gate found, or step through them all." : "Step through the phrases to see what the gate found."}
              </span>
            )}
          </p>
          <div className="-mr-2 flex shrink-0">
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
        <ThrowClaim onThrow={throwClaim} />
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
    <div className={cn("transition-opacity duration-500", status === "loading" && "invisible opacity-0", (status === "static" || status === "unavailable") && "hidden")}>
      <div role="group" aria-label="Stage of the scene" className="relative grid grid-cols-3 rounded-lg border border-input p-0.5 lg:grid-cols-1">
        {/* One pill that travels: across on a phone, down beside the scene on a wide screen. */}
        <span
          aria-hidden
          style={{ "--mode": mode } as React.CSSProperties}
          className="absolute top-0.5 left-0.5 h-[calc(100%-4px)] w-[calc((100%-4px)/3)] translate-x-[calc(var(--mode)*100%)] rounded-md border border-select bg-selected transition-transform duration-300 ease-settle lg:h-[calc((100%-4px)/3)] lg:w-[calc(100%-4px)] lg:translate-x-0 lg:translate-y-[calc(var(--mode)*100%)]"
        />
        {MODES.map(({ name, at }, i) => (
          <button
            key={name}
            type="button"
            aria-pressed={mode === i}
            onClick={() => controls.current?.seek(at, true)}
            className="relative flex min-h-11 items-center justify-center gap-x-3 rounded-md px-1.5 leading-tight text-body transition-colors hover:text-foreground aria-pressed:font-semibold aria-pressed:text-foreground lg:justify-start lg:px-3 max-sm:flex-col max-sm:py-1.5 max-sm:text-[0.8125rem]"
          >
            <span className="tabular-nums">0{i + 1}</span>
            {name}
          </button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-3">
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
