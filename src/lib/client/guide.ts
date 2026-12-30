import { useSyncExternalStore } from "react";

export type GuidePage = "landing" | "workspace";
export interface Guide {
  page: GuidePage;
  /** Where it began. The first step in the workspace is left out when there is a review already. */
  first: number;
  at: number;
}

export const GUIDE_KEY = "briefready:guide";

let guide: Guide | null = null;
/** Null until somebody asks. Kept here as well, so a browser that saves nothing is still only asked once a visit. */
let answered: boolean | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

function hasAnswered(): boolean {
  if (answered === null) {
    try {
      answered = localStorage.getItem(GUIDE_KEY) !== null;
    } catch {
      answered = false;
    }
  }
  return answered;
}
function answer() {
  answered = true;
  try {
    localStorage.setItem(GUIDE_KEY, "asked");
  } catch {
    // Storage is blocked. The offer stays away for this visit.
  }
}

export function subscribeGuide(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
export const currentGuide = () => guide;
export const shouldAsk = () => guide === null && !hasAnswered();

export function startGuide(page: GuidePage, first = 0) {
  answer();
  guide = { page, first, at: first };
  tell();
}
export function moveGuide(at: number) {
  if (!guide) return;
  guide = { ...guide, at: Math.max(guide.first, at) };
  tell();
}
export function stopGuide() {
  if (!guide) return;
  guide = null;
  tell();
}
export function declineGuide() {
  answer();
  tell();
}
/** A page has come up. A guide that began on the first page goes on in the workspace, whichever way the visitor came in. */
export function arriveAt(page: GuidePage, first: number) {
  if (!guide || guide.page === page) return;
  if (page === "workspace") startGuide(page, first);
  else stopGuide();
}

const none = () => null;
const no = () => false;
export const useGuide = () => useSyncExternalStore(subscribeGuide, currentGuide, none);
export const useShouldAsk = () => useSyncExternalStore(subscribeGuide, shouldAsk, no);
