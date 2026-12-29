"use client";

import { Check, Copy, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older browsers and embedded pages block the clipboard API but may allow this.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (!copied) throw new Error("copy blocked");
  }
}

export function CopyButton({ label, getText, disabled }: { label: string; getText: () => string; disabled?: boolean }) {
  const [result, setResult] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (result === "idle") return;
    const timer = setTimeout(() => setResult("idle"), 2200);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = () => writeClipboard(getText()).then(() => setResult("copied"), () => setResult("failed"));
  const Icon = result === "copied" ? Check : result === "failed" ? TriangleAlert : Copy;

  return (
    <Button onClick={copy} disabled={disabled} className="h-9 min-w-36 px-3 max-lg:h-11 max-sm:min-w-0 max-sm:px-2.5">
      <Icon aria-hidden className="max-sm:hidden" />
      <span aria-live="polite">
        {result === "copied" ? "Copied!" : result === "failed" ? "Copy failed" : label}
      </span>
    </Button>
  );
}
