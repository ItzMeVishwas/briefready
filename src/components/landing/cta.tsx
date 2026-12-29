import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { STORY_SAMPLE } from "@/lib/landing/story";
import { cn } from "@/lib/utils";
import { sampleHref } from "@/lib/workspace/sample-link";

const base =
  "inline-flex h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold whitespace-nowrap transition-[color,background-color,border-color,scale] duration-200 ease-settle active:scale-[0.98]";

/** The two ways in: an empty workspace, or a sample already running. */
export function Actions({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3 max-sm:flex-col", className)}>
      <Link href="/workspace" className={cn(base, "bg-primary text-primary-foreground hover:bg-[#7dd3fc]")}>
        Open Workspace
      </Link>
      <Link href={sampleHref(STORY_SAMPLE.id)} className={cn(base, "border border-input text-foreground hover:border-primary hover:bg-selected")}>
        Try Salon WhatsApp Case
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}
