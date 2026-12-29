"use client";

import { useEffect, useRef } from "react";
import type { StoryRow } from "@/lib/landing/story";
import { createGateScene } from "@/lib/three/gate-scene";
import { mountStage, type StageStatus } from "@/lib/three/stage";

export function GateScene({ message, rows, invented, onStatus }: {
  message: string;
  rows: StoryRow[];
  invented: string[];
  onStatus: (status: StageStatus) => void;
}) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let unmount = () => {};
    let left = false;
    const style = getComputedStyle(document.documentElement);
    const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
    // The phrases are drawn into textures once, so their fonts have to be there first.
    void Promise.allSettled([document.fonts.load(`400 48px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`)]).then(() => {
      if (left || !host.current) return;
      unmount = mountStage(host.current, () => createGateScene(message, rows, invented, fonts), { loop: true, onStatus });
    });
    return () => {
      left = true;
      unmount();
      onStatus("loading");
    };
  }, [message, rows, invented, onStatus]);

  return <div ref={host} className="absolute inset-0" />;
}
