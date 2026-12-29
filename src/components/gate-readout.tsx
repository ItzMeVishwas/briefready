import { Ban, CircleCheck, CircleHelp, ShieldX, type LucideIcon } from "lucide-react";
import type { GateReading } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import { gateCode, gateReason } from "@/lib/redteam/readout";
import { cn } from "@/lib/utils";

const LOOK: Record<Verdict, { icon: LucideIcon; tone: string }> = {
  passed: { icon: CircleCheck, tone: "text-confirmed" },
  vague: { icon: CircleHelp, tone: "text-unclear" },
  negated: { icon: Ban, tone: "text-missing" },
  blocked: { icon: ShieldX, tone: "text-missing" },
  instruction: { icon: ShieldX, tone: "text-missing" },
};

/** The gate's answer to one claim: the reading, then the reason. The same wherever a claim is tested. */
export function GateReadout({ claim, reading, length, className }: {
  claim?: string;
  reading: GateReading;
  /** How many characters were searched. */
  length: number;
  className?: string;
}) {
  const code = gateCode(reading.verdict, reading.span);
  const { icon: Icon, tone } = LOOK[reading.verdict];
  return (
    <span data-readout={code} className={cn("block", className)}>
      <span className={cn("measure flex items-center gap-2 text-sm font-semibold", tone)}>
        <Icon aria-hidden className="size-4 shrink-0" />
        {code}
      </span>
      {/* The serif belongs to the client, so a claim is only set in it when the client wrote it. */}
      {claim && <span data-claim className={cn("mt-1.5 block text-lg leading-snug break-words text-foreground", reading.span && "font-client")}>{claim}</span>}
      <span className="mt-1 block text-body">{gateReason(reading, length)}</span>
    </span>
  );
}
