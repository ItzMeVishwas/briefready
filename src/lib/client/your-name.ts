import { useSyncExternalStore } from "react";

const NAME_KEY = "briefready:your-name";
const LONGEST = 80;
/** Null until it has been looked up. Kept here as well, so a browser that saves nothing still knows it for this visit. */
let name: string | null = null;
const listeners = new Set<() => void>();

/** The name the user signs their replies with. It stays in this browser and is never sent to the AI. */
export function yourName(): string {
  if (name === null) {
    try {
      name = localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      name = "";
    }
  }
  return name;
}

/** An empty name is forgotten. */
export function saveName(next: string) {
  name = next.replace(/\s+/g, " ").trim().slice(0, LONGEST);
  try {
    if (name) localStorage.setItem(NAME_KEY, name);
    else localStorage.removeItem(NAME_KEY);
  } catch {
    // Storage is blocked. The name is known for this visit.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useYourName = () => useSyncExternalStore(subscribe, yourName, () => "");
