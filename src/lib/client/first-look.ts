import { useEffect, useRef, useState } from "react";
import type { FirstLook } from "../workspace/first-look";

/** Short enough to feel live, long enough that a fast typist does not start a reading for every letter. */
const PAUSE_MS = 140;

/**
 * What the built-in rules read in the box, kept in step with typing. The work is done in a thread of its own, so a
 * long message never makes the box stutter. In a browser without that, the sheet simply stays blank until the review.
 */
export function useFirstLook(text: string): FirstLook | null {
  const [look, setLook] = useState<FirstLook | null>(null);
  const worker = useRef<Worker | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const id = ++latest.current;
    if (!text.trim()) return;
    const timer = setTimeout(() => {
      try {
        if (!worker.current) {
          worker.current = new Worker(new URL("./first-look.worker.ts", import.meta.url), { type: "module" });
          worker.current.onmessage = ({ data }: MessageEvent<{ id: number; look: FirstLook | null }>) => {
            if (data.id === latest.current) setLook(data.look);
          };
        }
        worker.current.postMessage({ id, text });
      } catch {
        // No threads here, so there is no first look.
      }
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  useEffect(() => () => {
    worker.current?.terminate();
    worker.current = null;
  }, []);

  return text.trim() ? look : null;
}
