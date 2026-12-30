"use client";

import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { motion } from "motion/react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import { filterCommands } from "@/lib/workspace/commands";
import { Glass } from "./glass";
import { BACKDROP, returnFocus, SURFACE } from "./overlay";
import { ActivePill } from "./segmented";

export interface Command {
  id: string;
  label: string;
  keywords: string;
  icon: LucideIcon;
  run: () => void;
}

export function CommandPalette({ open, onClose, commands }: { open: boolean; onClose: () => void; commands: Command[] }) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={BACKDROP} />
        <Dialog.Content
          {...returnFocus}
          aria-describedby={undefined}
          className={cn(SURFACE, "top-[12dvh] left-1/2 w-[min(36rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-xl duration-180 data-open:fade-in-0 data-open:zoom-in-96 data-closed:fade-out-0")}
        >
          <Glass />
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Commands commands={commands} onClose={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Commands({ commands, onClose }: { commands: Command[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const found = filterCommands(commands, query);
  const active = Math.min(index, found.length - 1);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    onClose();
    command.run();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step && found.length > 0) {
      event.preventDefault();
      setIndex((active + step + found.length) % found.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(found[active]);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-3 border-b px-4">
        <Search aria-hidden className="size-4 shrink-0 text-body" />
        <input
          role="combobox"
          aria-expanded
          aria-controls="command-list"
          aria-activedescendant={found[active] && `command-${found[active].id}`}
          aria-label="Search commands"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search commands…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
          className="h-13 min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
        />
        <kbd className="rounded-md border border-input px-1.5 py-0.5 font-sans text-[0.8125rem] text-body max-sm:hidden">Esc</kbd>
      </div>
      <motion.ul layoutScroll ref={list} id="command-list" role="listbox" aria-label="Commands" className="max-h-[min(24rem,60dvh)] overflow-y-auto overscroll-contain p-2">
        {found.map((command, i) => (
          <li
            key={command.id}
            id={`command-${command.id}`}
            role="option"
            aria-selected={i === active}
            onPointerMove={() => setIndex(i)}
            onClick={() => run(command)}
            className="relative flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-foreground max-lg:min-h-11"
          >
            {i === active && <ActivePill id="command-pill" />}
            <command.icon aria-hidden className="relative size-4 shrink-0 text-primary" />
            <span className="relative min-w-0 flex-1 truncate">{command.label}</span>
            {i === active && <CornerDownLeft aria-hidden className="relative size-4 text-body" />}
          </li>
        ))}
      </motion.ul>
      {found.length === 0 && <p role="status" className="px-5 pb-5 text-body">No command matches “{query}”.</p>}
    </div>
  );
}
