"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The pill that marks the active choice. Every switch in the app shares this movement. */
export function ActivePill({ id, className }: { id: string; className?: string }) {
  return (
    <motion.span
      aria-hidden
      layoutId={id}
      transition={{ type: "spring", stiffness: 480, damping: 38 }}
      className={cn("absolute inset-0 border border-select bg-selected", className)}
      style={{ borderRadius: 7 }}
    />
  );
}

/** A small set of choices, built on native radio buttons. */
export function Segmented<T extends string>({ name, label, options, value, onChange, quiet, className }: {
  name: string;
  label: string;
  options: ReadonlyArray<{ id: T; content: ReactNode }>;
  value: T;
  onChange: (id: T) => void;
  /** Without the frame, for a filter that is not the main thing on its panel. */
  quiet?: boolean;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex", !quiet && "rounded-lg border border-input bg-background/60 p-0.5", className)}>
      {options.map((o) => (
        <label key={o.id} className="relative flex-1 cursor-pointer">
          {value === o.id && <ActivePill id={`${name}-pill`} className={quiet ? "border-transparent bg-recessed" : undefined} />}
          <input
            type="radio"
            name={name}
            value={o.id}
            checked={value === o.id}
            onChange={() => onChange(o.id)}
            className="peer sr-only"
          />
          <span className="relative flex h-7 items-center justify-center gap-1.5 rounded-md px-2.5 whitespace-nowrap text-body transition-colors hover:text-foreground peer-checked:font-semibold peer-checked:text-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-ring max-lg:h-9 max-sm:px-2 max-[379px]:px-1.5 max-[379px]:text-[0.8125rem]">
            {o.content}
          </span>
        </label>
      ))}
    </div>
  );
}
