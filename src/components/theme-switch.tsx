"use client";

import { Moon, Sun } from "lucide-react";
import { switchTheme, useTheme } from "@/lib/client/theme";
import { cn } from "@/lib/utils";

/** The icon shows where the switch leads. Both are in the page, so the right one is there from the first paint. */
export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      data-theme-switch
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      onClick={() => switchTheme(next)}
      className={cn("grid size-9 shrink-0 place-items-center rounded-lg text-body transition-colors hover:bg-recessed hover:text-foreground max-lg:size-11", className)}
    >
      <Sun aria-hidden className="size-[1.125rem] not-dark:hidden" />
      <Moon aria-hidden className="size-[1.125rem] dark:hidden" />
    </button>
  );
}
