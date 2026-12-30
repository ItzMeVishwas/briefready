"use client";

import { useEffect, useRef } from "react";
import type { StoryRow } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import { useTheme } from "@/lib/client/theme";
import { readTheme } from "@/lib/theme/theme";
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
  const theme = useTheme();
  /** Set while the scene is running, so a new theme repaints it instead of building it again. */
  const repaint = useRef<((next: typeof theme) => void) | null>(null);

  useEffect(() => repaint.current?.(theme), [theme]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let left = false;
    const style = getComputedStyle(document.documentElement);
    const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
    // The phrases are drawn into textures once, so their fonts have to be there first.
    void Promise.allSettled([document.fonts.load(`400 48px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`)]).then(() => {
      if (left || !host.current) return;
      let scene: GateStageScene | undefined;
      const build = () => (scene = createGateScene(message, rows, invented, fonts, readTheme(document.documentElement.dataset.theme ?? null)));
      const stage = mountStage(host.current, build, { onStatus, onMotion, onProgress, onPick });
      dispose = stage.dispose;
      if (!scene) return;
      const { throwClaim, focus, paint } = scene;
      repaint.current = (next) => {
        paint(next);
        stage.wake();
      };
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
      repaint.current = null;
      dispose?.();
      onControls(null);
      onMotion("playing");
      onStatus("loading");
    };
  }, [message, rows, invented, onStatus, onMotion, onProgress, onPick, onControls]);

  return <div ref={host} className="absolute inset-0" />;
}
