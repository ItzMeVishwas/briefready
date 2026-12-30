import type { Action, WorkspaceState } from "./state";

/** The parts of the state that hold the user's work on a review. Settings and the text in the box are not among them. */
const PARTS = ["overrides", "briefEdits", "checklist", "questions", "cited", "asked", "answers", "nextId"] as const;
type Work = Pick<WorkspaceState, (typeof PARTS)[number]>;

export interface Timeline {
  past: Work[];
  future: Work[];
}

export const NOTHING_TO_UNDO: Timeline = { past: [], future: [] };
const LIMIT = 100;

const workOf = (state: WorkspaceState) => Object.fromEntries(PARTS.map((part) => [part, state[part]])) as Work;
const same = (a: Work, b: Work) => PARTS.every((part) => a[part] === b[part]);

/** Remembers how things were before an edit. A different review has a history of its own, so it starts over. */
export function record(timeline: Timeline, before: WorkspaceState, after: WorkspaceState, action: Action): Timeline {
  if (action.type === "reviewed" || action.type === "restore" || action.type === "clear") return NOTHING_TO_UNDO;
  if (same(before, after)) return timeline;
  return { past: [...timeline.past, workOf(before)].slice(-LIMIT), future: [] };
}

type Step = { timeline: Timeline; state: WorkspaceState } | null;

export function undo({ past, future }: Timeline, state: WorkspaceState): Step {
  const last = past.at(-1);
  return last ? { timeline: { past: past.slice(0, -1), future: [workOf(state), ...future] }, state: { ...state, ...last } } : null;
}

export function redo({ past, future }: Timeline, state: WorkspaceState): Step {
  const [next, ...rest] = future;
  return next ? { timeline: { past: [...past, workOf(state)], future: rest }, state: { ...state, ...next } } : null;
}
