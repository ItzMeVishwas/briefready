"use client";

import { Check, Copy, TriangleAlert, type LucideIcon } from "lucide-react";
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

  return (
    <Button onClick={copy} disabled={disabled} variant={variant} className="h-9 min-w-36 px-3 max-lg:h-11 max-sm:min-w-0 max-sm:px-2 max-[379px]:px-1.5 max-[379px]:text-[0.8125rem]">
      <Icon aria-hidden className="max-sm:hidden" />
      <span aria-live="polite">
        {result === "copied" ? "Copied!" : result === "failed" ? "Copy failed" : label}
      </span>
    </Button>
  );
}
