"use client";

import { useEffect, useRef } from "react";
import { createDepthScene, type BackdropScene } from "@/lib/three/depth-scene";
import { mountStage } from "@/lib/three/stage";
import { cn } from "@/lib/utils";

/**
 * The glass behind the workspace. It draws only when the window, the pointer or a sweep moves, so it costs
 * nothing at rest. `quiet` is for when there is work on screen: it then shows only as a trace between the panels.
 */
export function DepthScene({ quiet, done, stopped }: { quiet: boolean; done: number; stopped: number }) {
  const host = useRef<HTMLDivElement>(null);
  const sweep = useRef<BackdropScene["sweep"] | null>(null);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let scene: BackdropScene | undefined;
    const stage = mountStage(element, () => (scene = createDepthScene()), {
      onStatus: (status) => {
        element.dataset.webgl = status;
      },
    });
    sweep.current = (tone) => {
      scene?.sweep(tone);
      stage.wake();
    };
    return () => {
      sweep.current = null;
      stage.dispose();
    };
  }, []);

  useEffect(() => {
    if (done > 0) sweep.current?.("done");
  }, [done]);
  useEffect(() => {
    if (stopped > 0) sweep.current?.("stopped");
  }, [stopped]);

  return (
    <div
      ref={host}
      aria-hidden
      data-webgl="loading"
      data-backdrop={quiet ? "quiet" : "open"}
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 transition-opacity duration-700",
        quiet ? "opacity-15" : "opacity-40 [mask-image:linear-gradient(transparent_70%,#000_90%)] max-lg:opacity-0",
      )}
    />
  );
}
