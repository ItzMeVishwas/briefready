import Link from "next/link";
import { STORY_SAMPLE } from "@/lib/landing/story";
import { LinkWait } from "@/components/link-wait";
import { TO_WORKSPACE } from "@/components/page-gate";
import { cn } from "@/lib/utils";
import { sampleHref } from "@/lib/workspace/sample-link";

const base =
  "lit magnetic relative inline-flex h-12 items-center justify-center gap-2 rounded-lg px-5 text-base font-semibold whitespace-nowrap duration-200 ease-settle active:scale-[0.98]";

/** The two ways in: an empty workspace, or a sample already running. */
export function Actions({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-3 max-sm:flex-col", className)}>
      <Link href="/workspace" transitionTypes={TO_WORKSPACE} className={cn(base, "[--lit:var(--foreground)] bg-primary text-primary-foreground hover:bg-primary/85")}>
        Open Workspace
        <LinkWait />
      </Link>
      <Link href={sampleHref(STORY_SAMPLE.id)} transitionTypes={TO_WORKSPACE} className={cn(base, "border border-input text-foreground hover:border-primary hover:bg-selected")}>
        Try Salon WhatsApp Case
        <LinkWait />
      </Link>
    </div>
  );
}
