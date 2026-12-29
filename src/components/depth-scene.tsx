"use client";

import { useEffect, useRef } from "react";
import { createDepthScene } from "@/lib/three/depth-scene";
import { mountStage } from "@/lib/three/stage";

/** Draws one frame, then another only when the window or the pointer moves, so it costs nothing at rest. */
export function DepthScene() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    return mountStage(element, createDepthScene, {
      loop: false,
      onStatus: (status) => {
        element.dataset.webgl = status;
      },
    });
  }, []);
  return <div ref={host} aria-hidden data-webgl="loading" className="pointer-events-none fixed inset-0 -z-10 opacity-[0.09]" />;
}
