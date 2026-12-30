/** Runs something once the page is up and quiet, and at the latest after `within` milliseconds. Returns how to call it off. */
export function whenIdle(run: () => void, within = 1200): () => void {
  // Safari has no idle callback.
  if (!("requestIdleCallback" in window)) {
    const later = setTimeout(run, 200);
    return () => clearTimeout(later);
  }
  const idle = window.requestIdleCallback(run, { timeout: within });
  return () => window.cancelIdleCallback(idle);
}
