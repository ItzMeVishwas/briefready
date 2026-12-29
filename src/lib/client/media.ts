import { useSyncExternalStore } from "react";

const CALM = "(prefers-reduced-motion: reduce)";

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(CALM);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Whether motion is welcome. Null on the server and during hydration, when nobody knows yet. */
export const useCalm = (): boolean | null =>
  useSyncExternalStore<boolean | null>(subscribe, () => window.matchMedia(CALM).matches, () => null);
