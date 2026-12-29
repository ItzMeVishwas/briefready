import { cn } from "@/lib/utils";

/**
 * The surface behind a panel. It is a sibling of the panel's content, not its parent, so the
 * evidence tether can pass between the surface and the words.
 */
export const Glass = ({ className }: { className?: string }) => <span aria-hidden className={cn("slab", className)} />;
