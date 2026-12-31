"use client";

import { Check, Command, Eraser, FileSearch, History, FlaskConical, ShieldAlert } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { describeEntry, type HistoryEntry } from "@/lib/workspace/history";
import { useHistory } from "@/lib/workspace/store";
import { Brand } from "./brand";
import { GuideButton } from "./guide-offer";
import { PiiGuard } from "./pii-guard";
import { ThemeSwitch } from "./theme-switch";

interface Props {
  piiOn: boolean;
  names: string[];
  /** The other messages one click away, once there is a review on screen. */
  samples: ReactNode;
  /** The message whose review is on screen. */
  onScreen: string | null;
  onAttack: () => void;
  onAudit: () => void;
  onPalette: () => void;
  onOpen: (entry: HistoryEntry) => void;
  onClear: () => void;
  onGuide: () => void;
}

export function TopBar({ piiOn, names, samples, onScreen, onAttack, onAudit, onPalette, onOpen, onClear, onGuide }: Props) {
  return (
    <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-1 px-5 py-2 max-sm:px-3 lg:gap-x-2">
      <h1 className="sr-only">BriefReady workspace</h1>
      <Brand />
      <div className="mr-auto min-w-0 lg:pl-3 xl:pl-6">{samples}</div>
      <div className="max-sm:order-1 max-sm:-ml-2 max-sm:basis-full">
        <PiiGuard on={piiOn} names={names} />
      </div>
      <div className="flex">
        <GuideButton onStart={onGuide} className="max-[359px]:hidden" />
        <ThemeSwitch />
      </div>
      <ToolsMenu piiOn={piiOn} names={names} onScreen={onScreen} onAttack={onAttack} onAudit={onAudit} onPalette={onPalette} onOpen={onOpen} onClear={onClear} />
    </header>
  );
}

function ToolsMenu({ onAttack, onAudit, onPalette, onOpen, onClear, ...rest }: Pick<Props, "piiOn" | "names" | "onScreen" | "onAttack" | "onAudit" | "onPalette" | "onOpen" | "onClear">) {
  const trigger = useRef<HTMLButtonElement>(null);
  /**
   * Overlays give focus back to whatever had it when they opened. A menu item is gone by then,
   * so the choice waits until the menu has closed and its button has the focus.
   */
  const chosen = useRef<(() => void) | null>(null);
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button ref={trigger} variant="ghost" className="-mr-2 h-9 px-2 text-body max-lg:h-10">
          <FlaskConical aria-hidden className="max-xl:hidden" />
          Lab &amp; Tools
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-72 p-1.5"
        onCloseAutoFocus={(event) => {
          const run = chosen.current;
          if (!run) return;
          event.preventDefault();
          chosen.current = null;
          trigger.current?.focus();
          run();
        }}
      >
        <DropdownMenuItem onSelect={() => (chosen.current = onAttack)} className="items-start gap-2.5 px-2.5 py-2">
          <ShieldAlert aria-hidden className="mt-0.5" />
          <span>
            <span className="block font-medium text-foreground">Try to Break the Gate</span>
            <span className="block text-sm text-muted-foreground">Play a dishonest AI and see what gets stopped</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => (chosen.current = onAudit)} className="items-start gap-2.5 px-2.5 py-2">
          <FileSearch aria-hidden className="mt-0.5" />
          <span>
            <span className="block font-medium text-foreground">Check Another AI’s Brief</span>
            <span className="block text-sm text-muted-foreground">Paste what ChatGPT wrote and see what it made up</span>
          </span>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => (chosen.current = onPalette)} aria-keyshortcuts="Control+K Meta+K" className="gap-2.5 px-2.5 py-2">
          <Command aria-hidden />
          <span className="flex-1 font-medium text-foreground">Command palette</span>
          <kbd className="measure text-muted-foreground">Ctrl K</kbd>
        </DropdownMenuItem>
        <RecentReviews {...rest} onOpen={(entry) => (chosen.current = () => onOpen(entry))} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onClear} className="gap-2.5 px-2.5 py-2">
          <Eraser aria-hidden />
          <span className="font-medium text-foreground">Clear Session</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The last few reviews, kept in this browser only. The menu mounts this each time it opens, so the ages are fresh. */
function RecentReviews({ piiOn, names, onScreen, onOpen }: Pick<Props, "piiOn" | "names" | "onScreen" | "onOpen">) {
  const history = useHistory();
  const [now] = useState(() => Date.now());
  if (history.length === 0) return null;
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="px-2.5 pt-2 pb-1 text-sm font-normal text-muted-foreground">Recent reviews, kept in this browser only</DropdownMenuLabel>
      {history.map((entry) => {
        const { title, note } = describeEntry(entry, now, { piiOn, names });
        const current = entry.reviewed.text === onScreen;
        return (
          <DropdownMenuItem key={entry.reviewed.text} data-history onSelect={() => onOpen(entry)} className="items-start gap-2.5 px-2.5 py-1.5">
            {current ? <Check aria-hidden className="mt-1 text-primary" /> : <History aria-hidden className="mt-1" />}
            <span className="min-w-0 flex-1">
              <span className="block truncate font-client text-base text-foreground">{title}</span>
              <span className="block text-sm text-muted-foreground">{current && <span className="sr-only">On screen. </span>}{note}</span>
            </span>
          </DropdownMenuItem>
        );
      })}
    </>
  );
}
