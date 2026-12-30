import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { LinkWait } from "./link-wait";
import { TO_WORKSPACE } from "./page-gate";
import { ThemeSwitch } from "./theme-switch";

/** The frame of a page that someone opens from a link they were sent. */
export function LinkPage({ action, wide, children }: { action?: ReactNode; /** For a page that shows a document. */ wide?: boolean; children: ReactNode }) {
  const width = wide ? "max-w-[84rem]" : "max-w-6xl";
  return (
    <div className="min-h-dvh overflow-x-clip">
      <header className={cn("mx-auto flex min-h-14 items-center gap-2 px-5 py-2 max-sm:px-3", width)}>
        <div className="mr-auto"><Brand /></div>
        <ThemeSwitch />
        {action}
      </header>
      <main className={cn("mx-auto px-5 pt-8 pb-20 max-sm:px-3 max-sm:pt-4", width)}>{children}</main>
    </div>
  );
}

export function UnreadableLink({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div className="max-w-[60ch] py-16">
      <Icon aria-hidden className="size-7 text-muted-foreground" />
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance">{title}</h1>
      <p className="mt-3 text-lg leading-relaxed text-body">{children}</p>
      <Button asChild className="mt-6 h-11 px-4">
        <Link href="/workspace" transitionTypes={TO_WORKSPACE}>Review a Message of Your Own<ArrowRight aria-hidden /><LinkWait /></Link>
      </Button>
    </div>
  );
}
