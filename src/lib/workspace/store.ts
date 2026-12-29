import { useSyncExternalStore } from "react";
import { parseHistory, remember, type HistoryEntry } from "./history";
import { initialState, parseSaved, reduce, type Action, type WorkspaceState } from "./state";

const SESSION_KEY = "briefready:session";
const HISTORY_KEY = "briefready:history";
const listeners = new Set<() => void>();
const NONE: HistoryEntry[] = [];
let state: WorkspaceState | null = null;
let history: HistoryEntry[] | null = null;

/** Storage can be blocked by browser settings. The workspace then still works, without saving. */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Nothing to do: what is on screen stays as it is.
  }
}

/** The first browser read loads the saved session. The server always renders the empty state. */
function getSnapshot(): WorkspaceState {
  return (state ??= parseSaved(read(SESSION_KEY)) ?? initialState);
}

/** The last few reviews, newest first. */
export function currentHistory(): HistoryEntry[] {
  return (history ??= parseHistory(read(HISTORY_KEY)));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function dispatch(action: Action) {
  state = reduce(getSnapshot(), action);
  if (action.type === "clear") {
    history = [];
    write(SESSION_KEY, null);
    write(HISTORY_KEY, null);
  } else {
    write(SESSION_KEY, state);
    // Typing changes only the box, which is not part of any review.
    if (action.type !== "draft") {
      const saved = read(HISTORY_KEY);
      // Another tab may have added to the saved list since this one last looked.
      setHistory(remember(saved ? parseHistory(saved) : currentHistory(), state, Date.now(), action.type === "reviewed"));
    }
  }
  listeners.forEach((listener) => listener());
}

/** Replaces the list, to bring it back after Clear Session. */
export function setHistory(list: HistoryEntry[]) {
  history = list;
  write(HISTORY_KEY, list);
}

/** The state now, for code that runs after a wait and cannot use what it rendered with. */
export const currentState = getSnapshot;

export const useWorkspace = () => useSyncExternalStore(subscribe, getSnapshot, () => initialState);
export const useHistory = () => useSyncExternalStore(subscribe, currentHistory, () => NONE);
