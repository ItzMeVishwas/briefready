import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One workspace column: fixed heading, scrolling body, optional fixed footer. */
export function Pane({ title, footer, children, bodyClassName }: {
  title: string;
  footer?: ReactNode;
  children: ReactNode;
  bodyClassName?: string;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <h2 className="shrink-0 border-b px-4 py-2.5 text-[0.9375rem] font-semibold max-lg:sr-only">{title}</h2>
      <div data-pane-body className={cn("relative min-h-0 flex-1 px-4 py-4 lg:overflow-y-auto", bodyClassName)}>{children}</div>
      {footer && <div className="shrink-0 border-t bg-card px-4 py-2.5 max-lg:sticky max-lg:bottom-0">{footer}</div>}
    </div>
  );
}

export function PaneSkeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden className="space-y-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="space-y-2">
          <div className="h-3 w-1/3 animate-pulse rounded-sm bg-accent" />
          <div className="h-4 animate-pulse rounded-sm bg-recessed" style={{ width: `${90 - ((i * 17) % 40)}%` }} />
        </div>
      ))}
    </div>
  );
}
