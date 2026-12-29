"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import dynamic from "next/dynamic";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { useCalm } from "@/lib/client/media";
import type { StoryRow } from "@/lib/landing/story";
import type { Motion, StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";
import type { GateControls } from "./gate-scene";
import { ThrowClaim } from "./throw-claim";

const GateScene = dynamic(() => import("./gate-scene").then((m) => m.GateScene), { ssr: false });

const CONTROL = {
  playing: { label: "Pause", icon: Pause },
  paused: { label: "Play", icon: Play },
  done: { label: "Replay", icon: RotateCcw },
} satisfies Record<Motion, unknown>;

/** Places on the timeline worth stopping at. */
const STOPS = [
  { name: "Message", at: 0 },
  { name: "Gate", at: 0.37 },
  { name: "Brief", at: 1 },
];

const stopAt = (at: number) => (at < 0.2 ? "Message" : at < 0.9 ? "Gate" : "Brief");

/** Written straight to the slider: sixty renders a second would be wasted on one moving thumb. */
function mark(input: HTMLInputElement, at: number) {
  input.style.setProperty("--at", String(at));
  input.setAttribute("aria-valuetext", stopAt(at));
}

/** The 3D gate over its still picture. The picture shows until the first frame is drawn, or for good without WebGL. */
export function GateStage({ message, rows, invented, children }: {
  message: string;
  rows: StoryRow[];
  invented: string[];
  children: ReactNode;
}) {
  const calm = useCalm();
  const [status, setStatus] = useState<StageStatus>("loading");
  const [motion, setMotion] = useState<Motion>("playing");
  const controls = useRef<GateControls | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const shown = calm ? "static" : status;
  const live = shown === "ready";

  const takeControls = useCallback((next: GateControls | null) => {
    controls.current = next;
  }, []);
  const follow = useCallback((at: number) => {
    const input = slider.current;
    if (!input || input.matches(":active")) return;
    input.value = String(at);
    mark(input, at);
  }, []);

  return (
    <>
      <div data-webgl={shown} className="relative mt-6 min-h-[25rem] flex-1 max-[900px]:min-h-[34rem] max-sm:min-h-[30rem]">
        {calm === false && (
          <div className={cn("absolute inset-0 transition-opacity duration-700", live ? "opacity-100" : "invisible opacity-0")}>
            <GateScene
              message={message}
              rows={rows}
              invented={invented}
              onStatus={setStatus}
              onMotion={setMotion}
              onProgress={follow}
              onControls={takeControls}
            />
          </div>
        )}
        <div className={cn("h-full transition-opacity duration-500 sm:absolute sm:inset-0", live && "pointer-events-none opacity-0")}>{children}</div>
      </div>
      <div className="page-grid gap-y-6 pt-3 pb-8">
        <ThrowClaim text={message} onThrow={(claim, verdict) => controls.current?.throwClaim(claim, verdict)} className="col-span-12 max-lg:order-last lg:col-span-7" />
        <Scrubber live={live} motion={motion} slider={slider} controls={controls} />
      </div>
    </>
  );
}

function Scrubber({ live, motion, slider, controls }: {
  live: boolean;
  motion: Motion;
  slider: React.RefObject<HTMLInputElement | null>;
  controls: React.RefObject<GateControls | null>;
}) {
  const { label, icon: Icon } = CONTROL[motion];
  return (
    <div className={cn("col-span-12 flex items-start gap-4 transition-opacity duration-500 lg:col-span-5 lg:pt-7", !live && "invisible opacity-0 max-lg:hidden")}>
      <button
        type="button"
        data-motion={motion}
        aria-label={`${label} animation`}
        onClick={() => controls.current?.toggle()}
        className="grid size-12 shrink-0 place-items-center rounded-lg border border-input text-foreground transition-colors hover:border-primary hover:bg-selected"
      >
        <Icon aria-hidden className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <input
          ref={slider}
          type="range"
          min={0}
          max={1}
          step={0.005}
          defaultValue={0}
          aria-valuetext="Message"
          aria-label="Move through the scene, from the message to the brief"
          onChange={(e) => {
            const at = Number(e.target.value);
            mark(e.target, at);
            controls.current?.seek(at);
          }}
          className="scrubber block h-6 w-full"
        />
        <div className="relative h-7">
          {STOPS.map(({ name, at }) => (
            <button
              key={name}
              type="button"
              onClick={() => controls.current?.seek(at, true)}
              style={{ left: `${at * 100}%`, translate: `${at * -100}%` }}
              className="absolute top-0 min-h-7 rounded-sm text-body underline-offset-4 transition-colors hover:text-foreground hover:underline max-lg:min-h-9"
            >
              {name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
