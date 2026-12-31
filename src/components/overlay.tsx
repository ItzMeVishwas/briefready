"use client";

import { X } from "lucide-react";
import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Glass } from "./glass";

const BACKDROP =
  "fixed inset-0 z-40 bg-(--scrim) duration-200 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 data-closed:duration-120";
const SURFACE = "fixed z-50 text-sm text-body outline-none ease-settle data-open:animate-in data-closed:animate-out data-closed:duration-120";

const PLACEMENT = {
  center:
    "top-1/2 left-1/2 max-h-[min(46rem,calc(100dvh-2rem))] w-[min(60rem,calc(100vw-1.5rem))] -translate-1/2 rounded-lg duration-260 data-open:fade-in-0 data-open:zoom-in-96 data-closed:fade-out-0",
  small:
    "top-1/2 left-1/2 max-h-[calc(100dvh-1rem)] w-[min(26rem,calc(100vw-1.5rem))] -translate-1/2 rounded-lg duration-260 data-open:fade-in-0 data-open:zoom-in-96 data-closed:fade-out-0",
  side:
    "inset-y-0 right-0 w-[min(56rem,100vw)] rounded-l-lg max-sm:rounded-none duration-320 data-open:slide-in-from-right data-closed:slide-out-to-right",
};

/**
 * Radix returns focus to a dialog's own trigger. These open from buttons, shortcuts and commands,
 * so they remember what had focus. An overlay opened from the palette keeps the palette's opener.
 */
let opener: HTMLElement | null = null;
export const returnFocus = {
  onOpenAutoFocus: () => {
    const from = document.activeElement;
    if (from instanceof HTMLElement && !from.closest("[role=dialog]")) opener = from;
  },
  onCloseAutoFocus: (event: Event) => {
    event.preventDefault();
    if (!document.querySelector("[role=dialog][data-state=open]")) opener?.focus({ preventScroll: true });
  },
};

/** A solid surface over the workspace. Radix handles Escape and the focus trap. */
export function Overlay({ open, onClose, title, description, placement, children }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  placement: keyof typeof PLACEMENT;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={BACKDROP} />
        <Dialog.Content {...returnFocus} className={cn(SURFACE, "lit flex flex-col low:overflow-y-auto", PLACEMENT[placement])}>
          <Glass />
          <div className="relative flex items-start gap-4 border-b px-5 py-4">
            <div className="mr-auto min-w-0">
              <Dialog.Title className="text-lg font-bold tracking-tight">{title}</Dialog.Title>
              <Dialog.Description className="mt-1 max-w-[65ch] leading-relaxed text-body">{description}</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-lg" aria-label="Close" className="max-lg:size-11">
                <X aria-hidden />
              </Button>
            </Dialog.Close>
          </div>
          {/* Focusable, so it can be scrolled with the arrow keys when nothing inside takes focus. */}
          <div tabIndex={0} role="group" aria-label={title} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 low:flex-none low:overflow-visible focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export { BACKDROP, SURFACE };
