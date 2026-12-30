"use client";

import { useEffect, useRef } from "react";
import type { StoryRow } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import { createGateScene, type GateStageScene } from "@/lib/three/gate-scene";
import { mountStage, type Motion, type StageStatus } from "@/lib/three/stage";

/** What the controls under the scene can do to it. */
export interface GateControls {
  toggle: () => void;
  seek: (at: number, glide?: boolean) => void;
  throwClaim: (text: string, verdict: Verdict) => void;
  /** Frames one of the phrases, by its place in `heroPhrases`. */
  focus: (phrase: number | null) => void;
}

interface Props {
  message: string;
  rows: StoryRow[];
  invented: string[];
  onStatus: (status: StageStatus) => void;
  onMotion: (motion: Motion) => void;
  onProgress: (at: number) => void;
  onPick: (phrase: number) => void;
  /** Hands over the controls once the scene is built, and null when it is taken down. */
  onControls: (controls: GateControls | null) => void;
}

export function GateScene({ message, rows, invented, onStatus, onMotion, onProgress, onPick, onControls }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let left = false;
    const style = getComputedStyle(document.documentElement);
    const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
    // The phrases are drawn into textures once, so their fonts have to be there first.
    void Promise.allSettled([document.fonts.load(`400 48px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`)]).then(() => {
      if (left || !host.current) return;
      let scene: GateStageScene | undefined;
      const build = () => (scene = createGateScene(message, rows, invented, fonts));
      const stage = mountStage(host.current, build, { onStatus, onMotion, onProgress, onPick });
      dispose = stage.dispose;
      if (!scene) return;
      const { throwClaim, focus } = scene;
      onControls({
        toggle: stage.toggle,
        seek: stage.seek,
        focus: (phrase) => {
          focus(phrase);
          stage.wake();
        },
        throwClaim: (text, verdict) => {
          // The sheet has to be finished before anything new can land on it.
          stage.seek(1);
          throwClaim(text, verdict);
          stage.wake();
        },
      });
    });
    return () => {
      left = true;
      dispose?.();
      onControls(null);
      onMotion("playing");
      onStatus("loading");
    };
  }, [message, rows, invented, onStatus, onMotion, onProgress, onPick, onControls]);

  return <div ref={host} className="absolute inset-0" />;
}
