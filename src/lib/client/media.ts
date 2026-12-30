import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { canDraw } from "../three/graphics";
import { whenIdle } from "./idle";

/** Whether a media query matches. Null on the server and during hydration, when nobody knows yet. */
export function useMedia(query: string): boolean | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore<boolean | null>(subscribe, () => window.matchMedia(query).matches, () => null);
}

/** Whether to keep still. */
export const useCalm = () => useMedia("(prefers-reduced-motion: reduce)");
/** Whether the message and the work fit side by side. The same width as the `lg` breakpoint. */
export const useWide = () => useMedia("(width >= 64rem)");

let drawable: boolean | undefined;
/** Null until the page is up and quiet, then whether 3D scenes can run here. */
export function useGraphics(): boolean | null {
  const [able, setAble] = useState<boolean | null>(null);
  useEffect(() => whenIdle(() => setAble((drawable ??= canDraw()))), []);
  return able;
}
