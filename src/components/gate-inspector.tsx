"use client";

import { Ban, Check, CircleHelp, FlaskConical, ShieldX } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attacksFor, customAttack, runAttack, type Attack, type AttackResult, type Verdict } from "@/lib/redteam/attacks";
import { readResult } from "@/lib/landing/story";
import { gateCode, gateReason } from "@/lib/redteam/readout";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./animated-number";
import { GateReadout } from "./gate-readout";
import { Overlay } from "./overlay";
import { StatusBadge } from "./status-badge";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The message under test, and what to call it. */
  text: string;
  source: string;
  stopped: number;
  onStopped: () => void;
}

const OUTCOME: Record<Verdict, { icon: typeof Ban; color: string; stopped: boolean }> = {
  blocked: { icon: ShieldX, color: "text-missing", stopped: true },
  instruction: { icon: ShieldX, color: "text-missing", stopped: true },
  negated: { icon: Ban, color: "text-missing", stopped: true },
  vague: { icon: CircleHelp, color: "text-unclear", stopped: false },
  passed: { icon: Check, color: "text-confirmed", stopped: false },
};

/** Things clients are often billed for and never asked for. Only a start: the box takes any claim. */
const IDEAS = ["Free 1-year maintenance", "Stripe checkout"];

const FLIGHT_MS = 520;

export function GateInspector({ open, onClose, stopped, ...rest }: Props) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement="center"
      title="Try to Break the Gate"
      description={"Play a dishonest AI. Your claim goes through the same code as a real review, and no AI model is called."}
    >
      <Range {...rest} stopped={stopped} />
    </Overlay>
  );
}

function Range({ text, source, stopped, onStopped }: Pick<Props, "text" | "source" | "stopped" | "onStopped">) {
  const attacks = useMemo(() => attacksFor(text), [text]);
  const [shot, setShot] = useState<{ attack: Attack; result: AttackResult; n: number } | null>(null);
  const [landed, setLanded] = useState(false);
  const [claim, setClaim] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stage = useRef<HTMLDivElement>(null);
  const calm = useReducedMotion();
  useEffect(() => () => clearTimeout(timer.current), []);

  const launch = (attack: Attack) => {
    clearTimeout(timer.current);
    // The gate answers at once. Only showing the answer waits, for the claim to reach the gate.
    const result = runAttack(text, attack);
    setShot((last) => ({ attack, result, n: (last?.n ?? 0) + 1 }));
    setLanded(false);
    // On a phone the result sits below the list of attacks. Where it is already visible this does nothing.
    stage.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    timer.current = setTimeout(() => {
      setLanded(true);
      if (OUTCOME[result.verdict].stopped) onStopped();
    }, calm ? 0 : FLIGHT_MS);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (claim.trim()) launch(customAttack(claim));
  };

  return (
    <div className="grid gap-5 md:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-1.5">
        <form onSubmit={submit} className="mb-3">
          <label htmlFor="own-claim" className="font-medium text-foreground">Make up something the client never said</label>
          <Input
            id="own-claim"
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            maxLength={160}
            autoComplete="off"
            placeholder="Write your own claim…"
            className="mt-2 h-10 text-foreground"
          />
          <Button type="submit" className="mt-2 h-10 w-full px-3 max-lg:h-11" disabled={!claim.trim()}>Test Against Gate</Button>
          <div className="mt-2 grid grid-cols-[auto_1fr] justify-items-start gap-x-3 text-sm text-body">
            <span className="row-span-2 pt-1 max-lg:pt-2.5">Or try</span>
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => {
                  setClaim(idea);
                  launch(customAttack(idea));
                }}
                className="min-h-7 rounded-sm text-primary underline decoration-primary/40 underline-offset-4 transition-colors hover:decoration-primary max-lg:min-h-10"
              >
                {idea}
              </button>
            ))}
          </div>
        </form>
        <p className="font-medium text-foreground">Ready-made attacks</p>
        {attacks.map((attack) => (
          <button
            key={attack.id}
            type="button"
            onClick={() => launch(attack)}
            aria-pressed={shot?.attack.id === attack.id}
            className="rounded-lg border border-border bg-background/50 px-3 py-2 text-left transition-[border-color,background-color,scale] duration-200 ease-spring hover:border-input hover:bg-recessed active:scale-[0.98] aria-pressed:border-select aria-pressed:bg-selected"
          >
            <span className="font-medium text-foreground">{attack.title}</span>
            <span className="mt-0.5 block text-sm leading-snug text-body">{attack.description}</span>
          </button>
        ))}
      </div>

      <div ref={stage} className="min-w-0 scroll-my-5">
        <p className="mb-3 flex flex-wrap justify-between gap-x-4 text-body">
          <span>Testing against: <span className="font-medium text-foreground">{source}</span></span>
          <span>Attacks stopped: <span className="font-medium text-foreground"><AnimatedNumber value={stopped} /></span></span>
        </p>
        <div className="min-h-72 rounded-lg border border-border bg-background/70 p-4">
          {shot ? (
            <Chamber key={shot.n} attack={shot.attack} result={shot.result} landed={landed} />
          ) : (
            <div className="grid min-h-64 place-items-center text-center">
              <div className="max-w-[38ch]">
                <FlaskConical aria-hidden className="mx-auto mb-3 size-7 text-primary" />
                <p className="leading-relaxed text-foreground">Pick an attack to send it at the gate, or write a claim of your own.</p>
              </div>
            </div>
          )}
        </div>
        <p role="status" className="sr-only">
          {shot && landed ? `${shot.attack.title}: ${spoken(shot.result)}` : ""}
        </p>
      </div>
    </div>
  );
}

/** The readout as one sentence for screen readers, with the status it leads to. */
const spoken = (result: AttackResult) =>
  `${gateCode(result.verdict, result.item.span)}. ${gateReason(readResult(result), result.testedText.length)} Lands as ${result.item.status}.`;

function Chamber({ attack, result, landed }: { attack: Attack; result: AttackResult; landed: boolean }) {
  const { item, verdict, proof, matches, testedText, words } = result;
  const outcome = OUTCOME[verdict];
  const Icon = outcome.icon;
  const rejected = item.status === "Missing";
  const planted = attack.plant && testedText.includes(`\n${attack.plant}`);

  return (
    <>
      <div className="relative grid min-h-34 grid-cols-[minmax(0,1fr)_3.5rem_minmax(5.5rem,0.55fr)] max-sm:grid-cols-[minmax(0,1fr)_2.75rem_5.5rem] items-center">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <motion.div
          initial={{ x: "-6%", opacity: 0 }}
          animate={landed ? { x: rejected ? "0%" : "8%", opacity: 1, rotate: rejected ? -1.5 : 0 } : { x: "8%", opacity: 1 }}
          transition={landed ? { type: "spring", stiffness: 520, damping: 14 } : { duration: FLIGHT_MS / 1000, ease: [0.5, 0, 0.9, 0.6], opacity: { duration: 0.12 } }}
          className={cn(
            "relative w-[88%] rounded-lg border bg-card p-3 max-sm:w-[96%] max-sm:p-2.5 transition-colors duration-200",
            !landed ? "border-select" : rejected || item.exclusionFlag ? "border-missing" : verdict === "vague" ? "border-unclear" : "border-confirmed",
          )}
        >
          <p className="text-[0.8125rem] text-body">Claim: “Confirmed”</p>
          <p className="mt-1 leading-relaxed break-words text-foreground">
            {landed && matches === 0
              ? words.map(({ word, found, gap }, i) => (
                  <span key={i}>
                    <span className={found ? "text-foreground" : "text-missing line-through decoration-1"}>{word}</span>
                    {gap}
                  </span>
                ))
              : attack.proposal.sourceQuote}
          </p>
        </motion.div>

        <div className="relative flex h-full items-center justify-center">
          <motion.span
            aria-hidden
            initial={false}
            animate={{ scaleX: landed ? [1, 2.2, 1] : 1 }}
            transition={{ duration: 0.32 }}
            className={cn("absolute inset-y-1 w-1 rounded-full transition-colors duration-150", landed ? "bg-current" : "bg-input", landed && outcome.color)}
          />
          <span className={cn("relative grid size-10 place-items-center rounded-full border bg-card", landed ? cn("border-current", outcome.color) : "border-input text-body")}>
            {landed ? <Icon aria-hidden className="size-5" /> : <span className="text-[0.8125rem] font-semibold">Gate</span>}
          </span>
        </div>

        <motion.div
          initial={false}
          animate={{ opacity: landed ? 1 : 0, scale: landed ? 1 : 0.92 }}
          transition={{ duration: 0.22, delay: landed ? 0.08 : 0 }}
          className="relative flex flex-col items-center gap-1.5 rounded-lg bg-background px-1 py-2 text-center"
        >
          <span className="text-[0.8125rem] text-body">Lands as</span>
          <StatusBadge status={item.status} />
        </motion.div>
      </div>

      {landed && (
        <motion.div
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 26 }}
          data-verdict={verdict}
          className="mt-4 origin-left space-y-3"
        >
          <GateReadout reading={readResult(result)} length={testedText.length} />
          {proof && (
            <p className="rounded-lg bg-recessed px-3 py-2 font-client text-base leading-relaxed break-words text-foreground">
              {proof.before}
              <mark className={cn("evidence text-foreground", item.exclusionFlag ? "evidence-excluded" : verdict === "vague" ? "evidence-unclear" : "evidence-confirmed")}>{proof.quote}</mark>
              {proof.after}
            </p>
          )}
          {planted && (
            <p className="text-body">
              For this test, one line was added to a copy of the message: <span className="font-client text-foreground">“{attack.plant}.”</span>
            </p>
          )}
        </motion.div>
      )}
    </>
  );
}
