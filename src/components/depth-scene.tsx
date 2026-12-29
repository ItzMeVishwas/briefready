"use client";

import { useEffect, useRef } from "react";
import { createDepthScene } from "@/lib/three/depth-scene";
import { mountStage } from "@/lib/three/stage";

/** Nothing here plays, so it draws only when the window or the pointer moves and costs nothing at rest. */
export function DepthScene() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    return mountStage(element, createDepthScene, {
      onStatus: (status) => {
        element.dataset.webgl = status;
      },
    }).dispose;
  }, []);
  return <div ref={host} aria-hidden data-webgl="loading" className="pointer-events-none fixed inset-0 -z-10 opacity-40 [mask-image:linear-gradient(transparent_52%,#000_76%)]" />;
}
