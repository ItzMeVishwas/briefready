"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const SLOW_MS = 4000;

/** Appears only when a review takes longer than usual. It floats, so the page does not move under the reader. */
export function SlowNotice({ onCancel }: { onCancel: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, []);
  return slow && (
    <p role="status" className="fixed inset-x-3 bottom-4 z-30 mx-auto flex w-fit flex-wrap items-center gap-x-2 rounded-lg border border-input bg-popover px-4 py-1.5 text-foreground shadow-xl shadow-black/50">
      The AI is slow right now. A backup takes over within 25 seconds.
      <Button variant="ghost" onClick={onCancel} className="h-8 px-2 text-primary max-lg:h-10">Cancel</Button>
    </p>
  );
}
