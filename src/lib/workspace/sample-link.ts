import { SAMPLES, type Sample } from "../samples";
import type { WorkspaceState } from "./state";

export const SAMPLE_PARAM = "sample";
export const CHECK_PARAM = "check";
export const CHECK_HREF = `/workspace?${CHECK_PARAM}`;

export const sampleHref = (id: string) => `/workspace?${SAMPLE_PARAM}=${id}`;

/**
 * The sample a link asks for, or null when there is nothing to run. A saved review of the same
 * sample is kept, so a reload never spends quota or replaces the user's edits.
 */
export function sampleToRun(id: string | null | undefined, state: WorkspaceState): Sample | null {
  const sample = SAMPLES.find((s) => s.id === id);
  return sample && state.reviewed?.text !== sample.text ? sample : null;
}

/** Whether the box holds the user's own text that has not been reviewed, which a sample would overwrite. */
export function hasUnsentDraft({ draft, reviewed }: WorkspaceState): boolean {
  return draft.trim() !== "" && draft !== reviewed?.text && !SAMPLES.some((s) => s.text === draft);
}

/** Drops the sample from the address once the user works on something else, so a reload keeps their work. */
export function leaveSampleLink(text: string | null) {
  const id = new URLSearchParams(window.location.search).get(SAMPLE_PARAM);
  if (id !== null && SAMPLES.find((s) => s.id === id)?.text !== text) {
    window.history.replaceState(null, "", window.location.pathname);
  }
}
