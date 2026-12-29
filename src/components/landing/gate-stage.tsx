"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { useCalm } from "@/lib/client/media";
import type { StoryRow } from "@/lib/landing/story";
import type { StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";

const GateScene = dynamic(() => import("./gate-scene").then((m) => m.GateScene), { ssr: false });

/** The 3D gate over its still picture. The picture shows until the first frame is drawn, or for good without WebGL. */
export function GateStage({ message, rows, invented, children }: {
  message: string;
  rows: StoryRow[];
  invented: string[];
  children: ReactNode;
}) {
  const calm = useCalm();
  const [status, setStatus] = useState<StageStatus>("loading");
  const shown = calm ? "static" : status;
  const live = shown === "ready";
  return (
    <div data-webgl={shown} className="relative min-h-[24rem] flex-1 max-sm:mt-6 max-[900px]:min-h-[34rem]">
      {calm === false && (
        <div className={cn("absolute inset-0 transition-opacity duration-700", live ? "opacity-100" : "invisible opacity-0")}>
          <GateScene message={message} rows={rows} invented={invented} onStatus={setStatus} />
        </div>
      )}
      <div className={cn("h-full transition-opacity duration-500 sm:absolute sm:inset-0", live && "pointer-events-none opacity-0")}>{children}</div>
    </div>
  );
}
