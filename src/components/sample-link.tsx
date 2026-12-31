"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Sample } from "@/lib/samples";
import { CHECK_PARAM, SAMPLE_PARAM, sampleToRun } from "@/lib/workspace/sample-link";
import { currentState } from "@/lib/workspace/store";

/** Runs the sample named in the address, once for each time a link asks for it. */
export function SampleLink({ onRun }: { onRun: (sample: Sample) => void }) {
  const id = useSearchParams().get(SAMPLE_PARAM);
  // Next.js hides a page instead of unmounting it, and runs its effects again when it comes back.
  const handled = useRef<string | null>(null);
  const run = useEffectEvent(onRun);

  useEffect(() => {
    if (handled.current === id) return;
    handled.current = id;
    const sample = sampleToRun(id, currentState());
    if (sample) run(sample);
  }, [id]);

  return null;
}

/** Opens the check of another AI's brief when a link asks for it, and leaves the address clean, so a reload does not. */
export function CheckLink({ onOpen }: { onOpen: () => void }) {
  const wanted = useSearchParams().has(CHECK_PARAM);
  const open = useEffectEvent(onOpen);

  useEffect(() => {
    if (!wanted) return;
    window.history.replaceState(null, "", window.location.pathname);
    open();
  }, [wanted]);

  return null;
}
