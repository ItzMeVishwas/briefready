import { useSyncExternalStore } from "react";
import { BAR, readTheme, THEME_KEY, type Theme } from "../theme/theme";

const listeners = new Set<() => void>();
const current = (): Theme => readTheme(document.documentElement.dataset.theme ?? null);

function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", BAR[theme]);
  listeners.forEach((listener) => listener());
}

/** The page's own attribute is the one source of truth, so the script in the head and React can never disagree. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === THEME_KEY && paint(readTheme(event.newValue));
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Dark on the server and during hydration, which is what the page is sent as. */
export const useTheme = (): Theme => useSyncExternalStore(subscribe, current, () => "dark");

/** Changes the theme for good. Where the browser can, the gate's pane of glass sweeps the old one away. */
export function switchTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked. The theme still changes, for this visit.
  }
  const root = document.documentElement;
  const change = () => {
    root.dataset.switching = "";
    paint(theme);
    // Two frames: one to apply the new colours, one to be sure they were painted.
    requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.switching));
  };
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (calm || !document.startViewTransition || document.hidden) return change();
  try {
    document.startViewTransition({ update: change, types: ["theme"] });
  } catch {
    // An older browser knows the call, but not the named kind.
    change();
  }
}
