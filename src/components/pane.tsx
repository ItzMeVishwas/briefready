"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const BRIEF_TITLE = "Draft brief & client reply";

/**
 * One workspace column: heading with actions, optional fixed toolbar, scrolling body, optional fixed footer.
 * The checking columns lie straight on the obsidian. Only finished output is an object: a sheet of paper.
 */
export function Pane({ title, actions, rule, toolbar, footer, children, bodyClassName, paper, snug, fresh }: {
  title: string;
  actions?: ReactNode;
  /** Takes the place of the line under the heading. */
  rule?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  paper?: boolean;
  /** Keeps the footer right under a short body instead of at the bottom of the column. */
  snug?: boolean;
  /** Writes the sheet from left to right. Off when a saved session is restored. */
  fresh?: boolean;
}) {
  // On the obsidian a line is only as wide as the text it belongs to. On paper it runs to the edge of the sheet.
  const edge = paper ? "px-4" : "mx-4";
  return (
    <div className={cn("relative h-full min-h-0", paper && "paper sheet rounded-[3px]")}>
      {/* Above the tether layer, which sits at z-1. */}
      <div className={cn("relative z-2 flex h-full min-h-0 flex-col", paper && fresh && "sheet-in")}>
        <div className={cn(edge, "flex min-h-14 shrink-0 flex-wrap items-center gap-x-1 gap-y-1 py-2", !rule && "border-b", !actions && "max-lg:hidden")}>
          <h2 className="mr-auto text-lg font-semibold tracking-tight max-lg:sr-only lg:max-xl:text-base">{title}</h2>
          {actions}
        </div>
        {rule}
        {toolbar && <div className={cn(edge, "shrink-0 border-b", paper ? "py-2" : "py-1.5")}>{toolbar}</div>}
        <motion.div layoutScroll data-pane-body className={cn("relative min-h-0 px-4 py-4 lg:overflow-y-auto", snug ? "lg:shrink" : "flex-1", bodyClassName)}>
          {children}
        </motion.div>
        {footer && (
          <div className={cn("shrink-0 border-t py-2.5", edge, paper && "max-sm:px-3 max-[379px]:px-1 max-lg:sticky max-lg:bottom-0 max-lg:z-1 max-lg:rounded-b-[inherit] max-lg:bg-card")}>{footer}</div>
        )}
      </div>
    </div>
  );
}

export function PaneSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden className="space-y-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-1/3 animate-pulse rounded-sm bg-foreground/20" />
          <div className="h-4 animate-pulse rounded-sm bg-foreground/10" style={{ width: `${90 - ((i * 17) % 40)}%` }} />
        </div>
      ))}
    </div>
  );
}
