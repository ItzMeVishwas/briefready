import { useSyncExternalStore } from "react";
import { initialState, parseSaved, reduce, type Action, type WorkspaceState } from "./state";

const STORAGE_KEY = "briefready:session";
const listeners = new Set<() => void>();
let state: WorkspaceState | null = null;

/** The first browser read loads the saved session. The server always renders the empty state. */
function getSnapshot(): WorkspaceState {
  state ??= readSaved() ?? initialState;
  return state;
}

function readSaved(): WorkspaceState | null {
  try {
    return parseSaved(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null; // storage can be blocked by browser settings
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dispatch(action: Action) {
  state = reduce(getSnapshot(), action);
  try {
    if (action.type === "clear") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // The workspace still works without saving.
  }
  listeners.forEach((listener) => listener());
}

/** The state now, for code that runs after a wait and cannot use what it rendered with. */
export const currentState = getSnapshot;

export const useWorkspace = () => useSyncExternalStore(subscribe, getSnapshot, () => initialState);
