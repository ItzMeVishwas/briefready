"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Glass } from "./glass";

/** One workspace column: heading with actions, optional fixed toolbar, scrolling body, optional fixed footer. */
export function Pane({ n, title, actions, toolbar, footer, children, bodyClassName }: {
  /** Place in the reading order. */
  n: string;
  title: string;
  actions?: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <div className="relative h-full min-h-0 rounded-lg">
      <Glass />
      {/* Above the tether layer, which sits at z-1. */}
      <div className="relative z-2 flex h-full min-h-0 flex-col">
        <div className={cn("flex min-h-13 shrink-0 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2", !actions && "max-lg:hidden")}>
          <h2 className="mr-auto flex items-baseline gap-2.5 text-[0.9375rem] font-semibold max-lg:sr-only">
            <span className="measure font-normal text-muted-foreground">{n}</span>
            {title}
          </h2>
          {actions}
        </div>
        {toolbar && <div className="shrink-0 border-b px-4 py-2">{toolbar}</div>}
        <motion.div layoutScroll data-pane-body className={cn("relative min-h-0 flex-1 px-4 py-4 lg:overflow-y-auto", bodyClassName)}>
          {children}
        </motion.div>
        {footer && (
          <div className="shrink-0 rounded-b-lg border-t px-4 py-2.5 max-lg:sticky max-lg:bottom-0 max-lg:z-1 max-lg:mx-px max-lg:mb-px max-lg:rounded-b-[7px] max-lg:bg-card max-sm:px-3">{footer}</div>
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
          <div className="h-3 w-1/3 animate-pulse rounded-sm bg-[#334155]" />
          <div className="h-4 animate-pulse rounded-sm bg-[#24324A]" style={{ width: `${90 - ((i * 17) % 40)}%` }} />
        </div>
      ))}
    </div>
  );
}
