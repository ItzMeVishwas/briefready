"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Glass } from "./glass";

/**
 * One workspace column: heading with actions, optional fixed toolbar, scrolling body, optional fixed footer.
 * Panels are obsidian. Only finished output is on paper.
 */
export function Pane({ title, actions, toolbar, footer, children, bodyClassName, paper, fresh }: {
  title: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
  paper?: boolean;
  /** Slides the sheet out. Off when a saved session is restored. */
  fresh?: boolean;
}) {
  return (
    <div className={cn("relative h-full min-h-0", paper ? "paper rounded-[3px]" : "rounded-lg", paper && fresh && "sheet-in")}>
      {paper ? <span aria-hidden className="sheet absolute inset-0 rounded-[inherit]" /> : <Glass />}
      {/* Above the tether layer, which sits at z-1. */}
      <div className="relative z-2 flex h-full min-h-0 flex-col">
        <div className={cn("flex min-h-13 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2", !actions && "max-lg:hidden")}>
          <h2 className="mr-auto text-[0.9375rem] font-semibold max-lg:sr-only">{title}</h2>
          {actions}
        </div>
        {toolbar && <div className="shrink-0 border-b px-4 py-2">{toolbar}</div>}
        <motion.div layoutScroll data-pane-body className={cn("relative min-h-0 flex-1 px-4 py-4 lg:overflow-y-auto", bodyClassName)}>
          {children}
        </motion.div>
        {footer && (
          <div className="shrink-0 rounded-b-lg border-t px-4 py-2.5 max-lg:sticky max-lg:bottom-0 max-lg:z-1 max-lg:mx-px max-lg:mb-px max-lg:rounded-b-[inherit] max-lg:bg-card max-sm:px-3">{footer}</div>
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
