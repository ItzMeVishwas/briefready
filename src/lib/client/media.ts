import { useCallback, useSyncExternalStore } from "react";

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
