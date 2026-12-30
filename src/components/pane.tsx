"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The parts every side of the workspace shares: a heading with actions, a fixed toolbar, a body that scrolls, and a
 * fixed footer. In the work panel the steps are the heading, so there it is only read out.
 */
export function Pane({ title, actions, rule, toolbar, footer, after, children, bodyClassName, work, snug, fresh }: {
  title: string;
  actions?: ReactNode;
  /** Takes the place of the line under the heading. */
  rule?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  /** Fills the room left under the footer of a snug pane. */
  after?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  /** One step of the work panel. */
  work?: boolean;
  /** Keeps the footer right under a short body instead of at the bottom of the column. */
  snug?: boolean;
  /** Writes the step from left to right. Off when a saved session is restored. */
  fresh?: boolean;
}) {
  const edge = work ? "px-5 max-lg:px-1" : "mx-4 max-lg:mx-1";
  return (
    // Above the tether, which sits at z-1.
    <div className={cn("relative z-2 flex h-full min-h-0 flex-col", fresh && "sheet-in")}>
      {work ? <h2 className="sr-only">{title}</h2> : (
        <div className={cn(edge, "flex min-h-14 shrink-0 flex-wrap items-center gap-x-1 gap-y-1 py-2", !rule && "border-b", !actions && "max-lg:hidden")}>
          <h2 className="mr-auto text-lg font-semibold tracking-tight max-lg:sr-only">{title}</h2>
          {actions}
        </div>
      )}
      {rule}
      {toolbar && <div className={cn(edge, "flex min-h-13 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b py-2")}>{toolbar}</div>}
      <motion.div
        layoutScroll
        data-pane-body
        className={cn("relative min-h-0 py-4 lg:overflow-y-auto", work ? "px-5 max-lg:px-1" : "px-4 max-lg:px-1", snug ? "lg:shrink" : "flex-1", bodyClassName)}
      >
        {children}
      </motion.div>
      {footer && (
        <div className={cn(edge, "shrink-0 border-t py-3", work && "max-lg:sticky max-lg:bottom-0 max-lg:z-3 max-lg:-mx-3 max-lg:bg-background max-lg:px-3")}>{footer}</div>
      )}
      {after}
    </div>
  );
}

export function PaneSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-12 items-center gap-8 border-b last:border-b-0">
          <div className="h-3 w-32 shrink-0 animate-pulse rounded-sm bg-foreground/10" />
          <div className="h-4 animate-pulse rounded-sm bg-foreground/15" style={{ width: `${46 - ((i * 13) % 24)}%`, animationDelay: `${i * 90}ms` }} />
        </div>
      ))}
    </div>
  );
}
