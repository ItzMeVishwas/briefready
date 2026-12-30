"use client";

import { Plus } from "lucide-react";
import { useEffect, useEffectEvent, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DIMENSIONS, type DimensionId } from "@/lib/dimensions";
import type { Replacement } from "@/lib/pii/masker";
import type { Span } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { snapSpan } from "@/lib/workspace/pick";

/** Files words of the message under one of the seven parts. The gate checks them like any other quote. */
export function AddTo({ children, onChoose, className, onOpenChange }: {
  children: ReactNode;
  onChoose: (dimension: DimensionId) => void;
  className?: string;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <DropdownMenu modal={false} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className={cn("h-8 px-2.5 max-lg:h-11", className)}>{children}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 p-1.5">
        <DropdownMenuLabel className="px-2 py-1 text-[0.8125rem] font-normal text-muted-foreground">Which part is it about?</DropdownMenuLabel>
        {DIMENSIONS.map((d) => (
          <DropdownMenuItem key={d.id} onSelect={() => onChoose(d.id)} className="min-h-8 px-2 text-foreground max-lg:min-h-11">{d.label}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Where a point of the browser's selection sits in the message. A hidden detail counts from its start or its end. */
function place(node: Node, offset: number, atEnd: boolean): number | null {
  const piece = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-at]");
  if (!piece) return null;
  const start = Number(piece.dataset.at);
  if (piece.dataset.whole) return start + (atEnd ? Number(piece.dataset.whole) : 0);
  return start + (node.nodeType === Node.TEXT_NODE ? offset : offset > 0 ? (piece.textContent?.length ?? 0) : 0);
}

/** Appears next to words the user has selected in the message, and offers to add them to the review. */
export function SelectionBar({ text, details, area, onAdd }: {
  text: string;
  details: Replacement[];
  /** Only a selection inside this element counts. */
  area: RefObject<HTMLElement | null>;
  onAdd: (dimension: DimensionId, span: Span) => void;
}) {
  const [found, setFound] = useState<{ span: Span; x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);

  const read = useEffectEvent(() => {
    // The menu takes the focus, and with it the selection. The words are remembered until it closes.
    if (open) return;
    const selection = window.getSelection();
    const range = selection && !selection.isCollapsed && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    if (!range || !area.current?.contains(range.commonAncestorContainer)) return setFound(null);
    const from = place(range.startContainer, range.startOffset, false);
    const to = place(range.endContainer, range.endOffset, true);
    const span = from === null || to === null ? null : snapSpan(text, [from, to], details);
    if (!span) return setFound(null);
    const box = Array.from(range.getClientRects()).at(-1) ?? range.getBoundingClientRect();
    setFound({ span, x: Math.max(8, Math.min(box.right, window.innerWidth - 190)), y: Math.min(box.bottom + 8, window.innerHeight - 56) });
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const later = () => {
      clearTimeout(timer);
      timer = setTimeout(read, 160);
    };
    document.addEventListener("selectionchange", later);
    window.addEventListener("resize", later);
    document.addEventListener("scroll", later, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", later);
      window.removeEventListener("resize", later);
      document.removeEventListener("scroll", later, true);
    };
  }, []);

  if (!found) return null;
  return createPortal(
    <div
      data-selection-bar
      style={{ left: found.x, top: found.y }}
      // Pressing the button must not clear the words it is about.
      onPointerDown={(e) => e.preventDefault()}
      className="lift fixed z-40 animate-in rounded-lg bg-popover fade-in-0 zoom-in-95 max-lg:inset-x-3 max-lg:top-auto! max-lg:bottom-4 max-lg:left-3!"
    >
      <AddTo
        className="border-primary bg-popover text-foreground hover:bg-selected max-lg:w-full"
        onOpenChange={setOpen}
        onChoose={(dimension) => {
          onAdd(dimension, found.span);
          window.getSelection()?.removeAllRanges();
          setFound(null);
        }}
      >
        <Plus aria-hidden />
        Add to Review
      </AddTo>
    </div>,
    document.body,
  );
}
