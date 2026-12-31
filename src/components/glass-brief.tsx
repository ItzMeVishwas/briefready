"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useCalm, useGraphics, useWide } from "@/lib/client/media";
import { TO_BE_CONFIRMED, type DimensionId } from "@/lib/dimensions";
import type { BriefView } from "@/lib/three/brief-scene";
import type { StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";
import { CLARITY_LOOK } from "./clarity-ring";

const GlassCanvas = dynamic(() => import("./glass-canvas").then((m) => m.GlassCanvas), { ssr: false });

type Room = "wide" | "tall" | null;
/** Long bars, bars for a narrow place, or nothing where the words in them could not be read. */
const roomOf = (width: number, height: number): Room => {
  if (width >= 380 && height >= 215 && width / height > 1.15) return "wide";
  return width >= 280 && height >= 400 ? "tall" : null;
};

/**
 * The brief as seven bars of glass, kept in step with the work. It repeats what the lists beside it say, so for a screen
 * reader and the keyboard it is a plain list. Where there is no 3D, `fallback` is shown.
 */
export function GlassBrief({ label, view, onJump, fallback, className }: {
  label: string;
  view: BriefView;
  /** Opens a part. Parts it is not given for cannot be opened. */
  onJump?: (id: DimensionId) => void;
  fallback: ReactNode;
  className?: string;
}) {
  const host = useRef<HTMLElement>(null);
  const calm = useCalm();
  const able = useGraphics();
  const wide = useWide();
  const [room, setRoom] = useState<Room>(null);
  const [status, setStatus] = useState<StageStatus>("loading");
  const [pointed, setPointed] = useState<DimensionId | null>(null);
  /** How often the glass broke down. A lost connection to the graphics card is worth one more try. A scene the card cannot draw is not worth a third. */
  const [failures, setFailures] = useState(0);
  const flat = calm || able === false || wide === false || failures > 1;
  const report = useCallback((next: StageStatus) => {
    setStatus(next);
    if (next === "unavailable") setFailures((n) => n + 1);
  }, []);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    const watch = new ResizeObserver(() => setRoom(roomOf(box.clientWidth, box.clientHeight)));
    watch.observe(box);
    return () => watch.disconnect();
  }, [flat]);

  if (flat) return fallback;
  const { parts, reading } = view;
  return (
    <section ref={host} aria-label={label} data-glass={room ? status : "none"} data-scope-stack className={cn("relative min-h-0", className)}>
      {able && room && (
        <GlassCanvas
          key={`${room} ${failures}`}
          tall={room === "tall"}
          view={pointed ? { ...view, current: pointed } : view}
          onStatus={report}
          onOver={onJump && ((bar) => setPointed(bar === null ? null : parts[bar].id))}
          onTap={onJump && ((bar) => onJump(parts[bar].id))}
        />
      )}
      {!reading && (
        <ul>
          {parts.map(({ id, label: name, state, line }) => {
            const says = `${name}: ${line ?? (state ? TO_BE_CONFIRMED : "empty")}${state ? `, ${CLARITY_LOOK[state].word}` : ""}`;
            return (
              <li key={id} className="sr-only focus-within:not-sr-only">
                {onJump ? (
                  <button
                    type="button"
                    onClick={() => onJump(id)}
                    onFocus={() => setPointed(id)}
                    onBlur={() => setPointed(null)}
                    className="absolute bottom-2 left-2 z-2 max-w-[calc(100%-1rem)] truncate rounded-md border border-input bg-popover px-2.5 py-1.5 text-foreground"
                  >
                    {says}
                  </button>
                ) : says}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
