"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useTheme } from "@/lib/client/theme";
import { readTheme } from "@/lib/theme/theme";
import { createBriefScene, type BriefScene, type BriefView } from "@/lib/three/brief-scene";
import { loadFonts } from "@/lib/three/fonts";
import { mountStage, type StageStatus } from "@/lib/three/stage";

export function GlassCanvas({ tall, view, onStatus, onOver, onTap }: {
  tall: boolean;
  view: BriefView;
  onStatus: (status: StageStatus) => void;
  onOver?: (bar: number | null) => void;
  onTap?: (bar: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  /** Set while the scene is running, so new words or a new theme change it instead of building it again. */
  const running = useRef<{ scene: BriefScene; wake: () => void } | null>(null);
  const latest = useRef(view);
  const over = useEffectEvent((bar: number | null) => onOver?.(bar));
  const tap = useEffectEvent((bar: number) => onTap?.(bar));

  useEffect(() => {
    latest.current = view;
    running.current?.scene.show(view);
    running.current?.wake();
  }, [view]);
  useEffect(() => {
    running.current?.scene.paint(theme);
    running.current?.wake();
  }, [theme]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let left = false;
    void loadFonts().then((fonts) => {
      const box = host.current;
      if (left || !box) return;
      let scene: BriefScene | undefined;
      const build = () => (scene = createBriefScene({ tall, view: latest.current, fonts, theme: readTheme(document.documentElement.dataset.theme ?? null) }));
      const stage = mountStage(box, build, { onStatus, onOver: over, onTap: tap, room: { above: 24, below: 24 } });
      dispose = stage.dispose;
      if (scene) running.current = { scene, wake: stage.wake };
    });
    return () => {
      left = true;
      running.current = null;
      dispose?.();
      over(null);
      onStatus("loading");
    };
  }, [tall, onStatus]);

  return <div ref={host} className="fade-out-soft absolute inset-0" />;
}
