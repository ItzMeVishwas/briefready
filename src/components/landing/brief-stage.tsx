"use client";

import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import type { Beat } from "@/lib/landing/answer-story";
import { useTheme } from "@/lib/client/theme";
import { createBriefScene, type BriefStageScene } from "@/lib/three/brief-scene";
import { mountStage, type StageStatus } from "@/lib/three/stage";
import { readTheme } from "@/lib/theme/theme";

/** The seven bars of glass, over the whole of the section they belong to. */
export function BriefStage({ beat, progress, onStatus }: { beat: Beat; progress: MotionValue<number>; onStatus: (status: StageStatus) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const running = useRef<{ scene: BriefStageScene; wake: () => void } | null>(null);
  const latest = useRef(beat);

  useEffect(() => {
    latest.current = beat;
    running.current?.scene.show(beat);
    running.current?.wake();
  }, [beat]);
  useEffect(() => {
    running.current?.scene.paint(theme);
    running.current?.wake();
  }, [theme]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let left = false;
    const style = getComputedStyle(document.documentElement);
    const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
    void Promise.allSettled([document.fonts.load(`400 84px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`)]).then(() => {
      if (left || !host.current) return;
      let scene: BriefStageScene | undefined;
      const stage = mountStage(host.current, () => (scene = createBriefScene(latest.current, fonts, readTheme(document.documentElement.dataset.theme ?? null))), { onStatus });
      if (!scene) return;
      const { turn } = scene;
      turn(progress.get());
      const stop = progress.on("change", (to) => {
        turn(to);
        stage.wake();
      });
      running.current = { scene, wake: stage.wake };
      dispose = () => {
        stop();
        stage.dispose();
      };
    });
    return () => {
      left = true;
      running.current = null;
      dispose?.();
      onStatus("loading");
    };
  }, [progress, onStatus]);

  return <div ref={host} className="absolute inset-0" />;
}
