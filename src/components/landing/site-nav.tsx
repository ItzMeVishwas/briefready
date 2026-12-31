import Link from "next/link";
import { Brand } from "@/components/brand";
import { LandingGuideButton } from "./landing-guide";
import { LinkWait } from "@/components/link-wait";
import { TO_WORKSPACE } from "@/components/page-gate";
import { ThemeSwitch } from "@/components/theme-switch";
import { LINKS } from "@/lib/landing/figures";

const LINK = "rounded-sm py-2 font-medium text-body underline-offset-4 hover:text-foreground hover:underline max-md:hidden";

/** Stays at the top of the page. It is the colour of the page, and gets its lower edge once something scrolls under it. */
export function SiteNav() {
  return (
    <header className="nav-edge sticky top-0 z-40 bg-background">
      <a href="#content" className="sr-only z-10 rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-4">Skip to the page</a>
      <div className="page-grid h-15 items-center max-md:flex max-md:justify-between">
        <div className="col-span-5 md:col-span-3"><Brand /></div>
        <nav aria-label="Main" className="col-span-7 flex items-center justify-end gap-6 max-md:gap-4 md:col-span-9">
          <a href="#check" className={LINK}>How it checks</a>
          <a href="#limits" className={LINK}>Limits</a>
          <a href={LINKS.code} className={LINK}>Code</a>
          <Link href="/workspace" transitionTypes={TO_WORKSPACE} className="relative inline-flex h-9 items-center rounded-lg border border-input px-3.5 max-[400px]:px-2.5 font-semibold text-foreground transition-colors hover:border-primary hover:bg-selected max-lg:h-11">
            Workspace
            <LinkWait />
          </Link>
          <div className="-mr-2 -ml-3 flex">
            <LandingGuideButton className="max-[359px]:hidden" />
            <ThemeSwitch />
          </div>
        </nav>
      </div>
    </header>
  );
}
