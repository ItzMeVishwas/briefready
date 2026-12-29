"use client";

import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { scrambleFrame } from "@/lib/pii/scramble";
import type { Replacement } from "@/lib/pii/masker";
import { cn } from "@/lib/utils";

/** A personal detail that scrambles into its token, and back, when PII Guard changes. */
export function PiiValue({ detail, hidden }: { detail: Pick<Replacement, "value" | "token">; hidden: boolean }) {
  const target = hidden ? detail.token : detail.value;
  const [shown, setShown] = useState(target);
  const previous = useRef(target);
  const calm = useReducedMotion();

  useEffect(() => {
    const from = previous.current;
    if (from === target) return;
    previous.current = target;
    const run = animate(0, 1, {
      duration: calm ? 0 : 0.26,
      ease: "linear",
      onUpdate: (p) => setShown(scrambleFrame(from, target, p)),
      onComplete: () => setShown(target),
    });
    return () => run.stop();
  }, [target, calm]);

  return (
    <span
      data-pii={hidden ? "hidden" : "shown"}
      title={hidden ? "PII Guard is on. A review sends only this token." : "PII Guard is off. A review sends this as written."}
      className={cn(
        "rounded-sm px-1 font-sans text-[0.86em] transition-colors",
        hidden ? "bg-selected text-on-selected" : "bg-recessed text-foreground underline decoration-unclear decoration-dotted underline-offset-4",
      )}
    >
      {shown}
    </span>
  );
}

/** Part of the message, with any personal details inside it shown as PII Guard currently has them. */
export function PiiText({ text, span: [start, end], details, hidden }: {
  text: string;
  span: readonly [number, number];
  details: Replacement[];
  hidden: boolean;
}) {
  const inside = details.filter((d) => d.start < end && d.end > start);
  if (inside.length === 0) return text.slice(start, end);
  return (
    <>
      {inside.map((d, i) => (
        <span key={d.start}>
          {text.slice(i === 0 ? start : inside[i - 1].end, Math.max(start, d.start))}
          <PiiValue detail={d} hidden={hidden} />
        </span>
      ))}
      {text.slice(Math.min(end, inside.at(-1)!.end), end)}
    </>
  );
}
