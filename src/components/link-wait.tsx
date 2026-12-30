"use client";

import { useLinkStatus } from "next/link";

/**
 * Goes inside a link that leads to another page. The next page's code may still be on its way when the link is
 * pressed, and until it arrives nothing else on the screen would change. The line waits a moment before it shows.
 */
export function LinkWait() {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending && <span aria-hidden className="link-wait" />}
      <span role="status" className="sr-only">{pending ? "Opening the page" : ""}</span>
    </>
  );
}
