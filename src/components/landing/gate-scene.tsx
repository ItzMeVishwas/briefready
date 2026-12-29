"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { StoryRow } from "@/lib/landing/story";
import { createGateScene } from "@/lib/three/gate-scene";
import { mountStage, type Motion, type Stage, type StageStatus } from "@/lib/three/stage";

const CONTROL = {
  playing: { label: "Pause", icon: Pause },
  paused: { label: "Play", icon: Play },
  done: { label: "Replay", icon: RotateCcw },
} satisfies Record<Motion, unknown>;

export function GateScene({ message, rows, invented, onStatus }: {
  message: string;
  rows: StoryRow[];
  invented: string[];
  onStatus: (status: StageStatus) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage>(null);
  const [motion, setMotion] = useState<Motion>("playing");
  const { label, icon: Icon } = CONTROL[motion];

  useEffect(() => {
    let left = false;
    const style = getComputedStyle(document.documentElement);
    const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
    // The phrases are drawn into textures once, so their fonts have to be there first.
    void Promise.allSettled([document.fonts.load(`400 48px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`)]).then(() => {
      if (left || !host.current) return;
      stage.current = mountStage(host.current, () => createGateScene(message, rows, invented, fonts), { onStatus, onMotion: setMotion });
    });
    return () => {
      left = true;
      stage.current?.dispose();
      stage.current = null;
      setMotion("playing");
      onStatus("loading");
    };
  }, [message, rows, invented, onStatus]);

  return (
    <>
      <div ref={host} className="absolute inset-0" />
      <div className="page-grid absolute inset-x-0 bottom-4">
        <button
          type="button"
          data-motion={motion}
          onClick={() => stage.current?.toggle()}
          className="col-span-12 flex h-10 items-center gap-2 justify-self-end rounded-md sm:justify-self-start border border-input bg-background px-3 text-body transition-colors hover:bg-recessed hover:text-foreground"
        >
          <Icon aria-hidden className="size-4" />
          {label}<span className="sr-only"> animation</span>
        </button>
      </div>
    </>
  );
}
