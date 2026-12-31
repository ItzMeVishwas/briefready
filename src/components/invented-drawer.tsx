"use client";

import { FileSearch, SearchX } from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { inventedFor } from "@/lib/redteam/invented";
import { briefRows, type WorkspaceState } from "@/lib/workspace/state";
import { Overlay } from "./overlay";
import { AddedByYou, SettledByYou, StatusBadge, ToBeConfirmedBadge } from "./status-badge";

export function InventedDrawer({ open, onClose, onAudit, state }: { open: boolean; onClose: () => void; onAudit: () => void; state: WorkspaceState }) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement="side"
      title="What Generic AI Would Invent"
      description="Typical guesses that fill the gaps in a thin request, beside what this client really said. We wrote the guesses as examples: no other AI was called. The proof check on each one is live."
    >
      {state.reviewed && <Comparison state={state} text={state.reviewed.text} />}
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4">
        <p className="mr-auto leading-relaxed text-body">Has another AI already written you a brief?</p>
        <Button variant="outline" onClick={onAudit} className="h-10 px-3 max-lg:h-11"><FileSearch aria-hidden />Check That One</Button>
      </div>
    </Overlay>
  );
}

function Comparison({ state, text }: { state: WorkspaceState; text: string }) {
  const rows = useMemo(() => briefRows(state), [state]);
  const invented = useMemo(() => inventedFor(text), [text]);
  const open = rows.filter((r) => r.unresolved).length;

  return (
    <>
      <div className="relative">
        {/* One sheet behind the right-hand column. On a phone each answer gets its own. */}
        <span aria-hidden className="sheet absolute inset-y-0 right-0 left-1/2 rounded-xl max-sm:hidden" />
        <div className="relative grid grid-cols-2 py-3 text-base font-semibold max-sm:hidden">
          <h3>A generic AI brief</h3>
          <h3 className="pl-5">BriefReady</h3>
        </div>
        <dl className="relative">
          {rows.map((row, i) => (
            <div key={row.id} className="grid sm:grid-cols-2 max-sm:border-t max-sm:py-4 max-sm:first:border-t-0 max-sm:first:pt-0">
              <dt className="sr-only">{row.label}</dt>
              <dd className="min-w-0 py-3 pr-5 max-sm:pt-0 max-sm:pr-0 sm:border-t">
                <span aria-hidden className="mb-1 block text-muted-foreground">{row.label}</span>
                <span className="text-sm text-body sm:sr-only max-sm:block">A generic AI brief<span className="sr-only">: </span></span>
                <span className="relative leading-relaxed text-missing">
                  <motion.s
                    initial={{ backgroundSize: "0% 1px" }}
                    animate={{ backgroundSize: "100% 1px" }}
                    transition={{ delay: 0.2 + i * 0.04, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-[linear-gradient(currentColor,currentColor)] bg-[position:0_55%] bg-no-repeat box-decoration-clone no-underline"
                  >
                    {invented[row.id] ?? "Nothing left to guess"}
                  </motion.s>
                </span>
                {invented[row.id] && (
                  <span className="mt-1 flex items-center gap-1.5 text-sm text-body">
                    <SearchX aria-hidden className="size-3.5 shrink-0 text-missing" />
                    Not in the message
                  </span>
                )}
              </dd>
              <dd className="flex min-w-0 flex-col items-start gap-1.5 px-5 py-3 max-sm:rounded-xl max-sm:sheet sm:border-t">
                <span aria-hidden className="-mb-0.5 text-muted-foreground max-sm:hidden">{row.label}</span>
                <span className="text-sm text-body sm:sr-only max-sm:-mb-1.5">BriefReady<span className="sr-only">: </span></span>
                {row.unresolved ? (
                  <ToBeConfirmedBadge />
                ) : (
                  <>
                    <span className="break-words whitespace-pre-line text-foreground">{row.text}</span>
                    {row.added ? <AddedByYou /> : row.byUser ? <SettledByYou /> : <StatusBadge status="Confirmed" />}
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="mt-4 leading-relaxed text-foreground">
        {open === 0
          ? "Every field is settled, so there is nothing left to guess."
          : `${open} ${open === 1 ? "line stays" : "lines stay"} “To be confirmed” instead of a guess.`}
      </p>
    </>
  );
}
