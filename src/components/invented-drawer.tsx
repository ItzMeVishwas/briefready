"use client";

import { SearchX } from "lucide-react";
import { motion } from "motion/react";
import { useMemo } from "react";
import { inventedFor } from "@/lib/redteam/invented";
import { briefRows, type WorkspaceState } from "@/lib/workspace/state";
import { Overlay } from "./overlay";
import { AddedByYou, StatusBadge, ToBeConfirmedBadge } from "./status-badge";

export function InventedDrawer({ open, onClose, state }: { open: boolean; onClose: () => void; state: WorkspaceState }) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement="side"
      title="What Generic AI Would Invent"
      description="Typical guesses that fill the gaps in a thin request, beside what this client really said. We wrote the guesses as examples: no other AI was called. The proof check on each one is live."
    >
      {state.reviewed && <Comparison state={state} text={state.reviewed.text} />}
    </Overlay>
  );
}

function Comparison({ state, text }: { state: WorkspaceState; text: string }) {
  const rows = useMemo(() => briefRows(state), [state]);
  const invented = useMemo(() => inventedFor(text), [text]);
  const open = rows.filter((r) => r.unresolved).length;

  return (
    <>
      <div className="mb-1 grid grid-cols-2 gap-5 font-semibold max-sm:hidden">
        <h3 className="text-missing">A generic AI brief</h3>
        <h3>BriefReady</h3>
      </div>
      <dl>
        {rows.map((row, i) => (
          <div key={row.id} className="border-t py-3 max-sm:first:border-t-0 max-sm:first:pt-0">
            <dt className="mb-1.5 font-medium text-foreground">{row.label}</dt>
            <div className="grid grid-cols-2 gap-5 max-sm:grid-cols-1 max-sm:gap-3">
              <dd className="min-w-0">
                <span className="text-[0.8125rem] text-body sm:sr-only max-sm:block">A generic AI brief<span className="sr-only">: </span></span>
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
                  <span className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-body">
                    <SearchX aria-hidden className="size-3.5 shrink-0 text-missing" />
                    Invented — 0 source proof
                  </span>
                )}
              </dd>
              <dd className="flex min-w-0 flex-col items-start gap-1.5">
                <span className="text-[0.8125rem] text-body sm:sr-only max-sm:-mb-1.5">BriefReady<span className="sr-only">: </span></span>
                {row.unresolved ? (
                  <ToBeConfirmedBadge />
                ) : (
                  <>
                    <span className="break-words whitespace-pre-line text-foreground">{row.text}</span>
                    {row.byUser ? <AddedByYou /> : <StatusBadge status="Confirmed" />}
                  </>
                )}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-2 border-t pt-4 leading-relaxed text-foreground">
        {open === 0
          ? "Every field is settled, so there is nothing left to guess."
          : `${open} ${open === 1 ? "line stays" : "lines stay"} “To be confirmed” instead of a guess.`}
      </p>
    </>
  );
}
