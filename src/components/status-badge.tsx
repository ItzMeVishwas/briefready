import { Ban, CircleCheck, CircleDashed, CircleHelp, MessageCircleReply, UserCheck, UserMinus, UserPen, type LucideIcon } from "lucide-react";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import type { Status } from "@/lib/schema";
import { cn } from "@/lib/utils";

const STYLES: Record<Status, { icon: LucideIcon; className: string }> = {
  Confirmed: { icon: CircleCheck, className: "border-confirmed-border bg-confirmed-surface text-confirmed" },
  Unclear: { icon: CircleHelp, className: "border-unclear-border bg-unclear-surface text-unclear" },
  Missing: { icon: CircleDashed, className: "border-missing-border bg-missing-surface text-missing" },
};

export const badgeClass =
  "inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap";

export const statusClass = (status: Status) => STYLES[status].className;
/** The colour alone, for a status that is one of many in a list. The icon and the word still go with it. */
export const statusTone = (status: Status) => ({ Confirmed: "text-confirmed", Unclear: "text-unclear", Missing: "text-missing" })[status];

export function StatusIcon({ status, className }: { status: Status; className?: string }) {
  const Icon = STYLES[status].icon;
  return <Icon aria-hidden className={cn("size-3.5 shrink-0", className)} />;
}

/** Icon, word and colour together, so status never depends on colour alone. */
export function StatusBadge({ status, label = status }: { status: Status; label?: string }) {
  return (
    <span role="img" aria-label={`Status: ${label}`} className={cn(badgeClass, statusClass(status))}>
      <StatusIcon status={status} />
      {label}
    </span>
  );
}

/** For words the client wrote in order to rule something out. Looks the same wherever it is raised. */
export const ExclusionFlag = () => (
  <span className={cn(badgeClass, statusClass("Missing"))}>
    <Ban aria-hidden className="size-3.5" />
    Exclusion flag
  </span>
);

/** Quieter than a status badge, because an honest gap is a normal part of a brief. Still icon, word and colour. */
export const ToBeConfirmedBadge = () => (
  <span role="img" aria-label={`Status: ${TO_BE_CONFIRMED}`} className="inline-flex items-center gap-1.5 font-medium whitespace-nowrap text-missing">
    <StatusIcon status="Missing" />
    {TO_BE_CONFIRMED}
  </span>
);

/** Words the user wrote. */
export function AddedByYou() {
  return (
    <span className={cn(badgeClass, "border-border bg-recessed text-primary")}>
      <UserPen aria-hidden className="size-3.5" />
      Added by you
    </span>
  );
}

/** The user decided, and the words are still the client's. */
export function SettledByYou() {
  return (
    <span className={cn(badgeClass, "border-border bg-recessed text-primary")}>
      <UserCheck aria-hidden className="size-3.5" />
      Settled by you
    </span>
  );
}

/** The words are in the message, and the user wants them neither in nor out. */
export function LeftOffByYou() {
  return (
    <span className={cn(badgeClass, "border-border bg-recessed text-primary")}>
      <UserMinus aria-hidden className="size-3.5" />
      Left off by you
    </span>
  );
}

/** For what the client said later, in answer to a question. It is their word, but it is not in the message. */
export function ClientsAnswer({ question }: { question?: string }) {
  return (
    <span title={question && `Asked: ${question}`} className={cn(badgeClass, "border-border bg-recessed text-confirmed")}>
      <MessageCircleReply aria-hidden className="size-3.5" />
      Client’s answer
    </span>
  );
}
