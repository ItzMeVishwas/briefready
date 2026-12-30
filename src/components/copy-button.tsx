"use client";

import { Check, Copy, TriangleAlert, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { writeClipboard } from "@/lib/client/clipboard";

export function CopyButton({ label, getText, disabled, variant, icon = Copy }: {
  label: string;
  getText: () => string | Promise<string>;
  disabled?: boolean;
  variant?: "default" | "outline";
  icon?: LucideIcon;
}) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (result === "idle") return;
    const timer = setTimeout(() => setResult("idle"), 2200);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = () => writeClipboard(getText()).then(() => setResult("copied"), () => setResult("failed"));
  const Icon = result === "copied" ? Check : result === "failed" ? TriangleAlert : icon;
  const words = result === "copied" ? "Copied!" : result === "failed" ? "Copy failed" : label;

  return (
    <Button onClick={copy} disabled={disabled} variant={variant} data-result={result} className="h-9 min-w-36 px-3 max-lg:h-11 max-sm:min-w-0 max-sm:px-2 max-[379px]:px-1.5 max-[379px]:text-[0.8125rem] lg:max-xl:min-w-0 lg:max-xl:px-1.5 lg:max-xl:text-[0.8125rem]">
      <span className="relative grid place-items-center overflow-clip">
        {/* Holds the width, so the bar around the button never moves. */}
        <span aria-hidden className="invisible col-start-1 row-start-1 flex items-center gap-1.5"><Icon className="max-sm:hidden lg:max-xl:hidden" />{label}</span>
        <AnimatePresence initial={false}>
          <motion.span
            key={result}
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -14, opacity: 0 }}
            transition={{ type: "spring", stiffness: 520, damping: 36 }}
            className="col-start-1 row-start-1 flex items-center gap-1.5"
          >
            <Icon aria-hidden className="max-sm:hidden lg:max-xl:hidden" />
            {words}
          </motion.span>
        </AnimatePresence>
      </span>
      <span role="status" className="sr-only">{result === "idle" ? "" : words}</span>
    </Button>
  );
}
