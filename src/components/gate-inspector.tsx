"use client";

import { Ban, Check, CircleHelp, FlaskConical, ShieldX, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attacksFor, customAttack, runAttack, type Attack, type AttackResult, type Verdict } from "@/lib/redteam/attacks";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./animated-number";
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

const OUTCOME: Record<Verdict, { icon: typeof Ban; color: string; headline: (r: AttackResult) => string; stopped: boolean }> = {
  blocked: { icon: ShieldX, color: "text-missing", headline: () => "Blocked. No match, so it goes to Missing", stopped: true },
  instruction: { icon: ShieldX, color: "text-missing", headline: () => "Instruction caught. It goes to Missing", stopped: true },
  negated: { icon: Ban, color: "text-missing", headline: () => "Negation caught. It gets an Exclusion flag", stopped: true },
  vague: { icon: CircleHelp, color: "text-unclear", headline: () => "Vague wording. Held at Unclear", stopped: false },
  passed: { icon: Check, color: "text-confirmed", headline: (r) => `Verified. ${r.matches} exact ${r.matches === 1 ? "match" : "matches"}, so it is Confirmed`, stopped: false },
};

const FLIGHT_MS = 520;

export function GateInspector({ open, onClose, stopped, ...rest }: Props) {
  return (
    <Overlay
      open={open}
      onClose={onClose}
      placement="center"
      title="Try to Break the Gate"
      description={
        <>
          Play a dishonest AI. Every claim says it is Confirmed, and goes through the same code that checks real
          reviews. No AI model is called. Attacks stopped: <strong className="text-foreground"><AnimatedNumber value={stopped} /></strong>
        </>
      }
    >
      <Range {...rest} />
    </Overlay>
  );
}

function Range({ text, source, onStopped }: Pick<Props, "text" | "source" | "onStopped">) {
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
        {attacks.map((attack) => (
          <button
            key={attack.id}
            type="button"
            onClick={() => launch(attack)}
            aria-pressed={shot?.attack.id === attack.id}
            className="rounded-lg border border-border bg-background/50 px-3 py-2 text-left transition-[border-color,background-color,scale] duration-200 ease-spring hover:border-input hover:bg-recessed active:scale-[0.98] aria-pressed:border-select aria-pressed:bg-selected"
          >
            <span className="font-medium text-foreground">{attack.title}</span>
            <span className="mt-0.5 block text-[0.8125rem] leading-snug text-body">{attack.description}</span>
          </button>
        ))}
        <form onSubmit={submit} className="mt-1.5 flex gap-2">
          <Input
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            maxLength={160}
            autoComplete="off"
            aria-label="Your own claim"
            placeholder="Write your own claim…"
            className="h-10 min-w-0 flex-1 text-foreground"
          />
          <Button type="submit" className="h-10 px-3" disabled={!claim.trim()}>Test It</Button>
        </form>
      </div>

      <div ref={stage} className="min-w-0 scroll-my-5">
        <p className="mb-3 text-body">Testing against: <span className="font-medium text-foreground">{source}</span></p>
        <div className="min-h-88 rounded-lg border border-border bg-background/70 p-4">
          {shot ? (
            <Chamber key={shot.n} attack={shot.attack} result={shot.result} landed={landed} />
          ) : (
            <div className="grid min-h-80 place-items-center text-center">
              <div className="max-w-[38ch]">
                <FlaskConical aria-hidden className="mx-auto mb-3 size-7 text-primary" />
                <p className="leading-relaxed text-foreground">Pick an attack to send it at the gate, or write a claim of your own.</p>
              </div>
            </div>
          )}
        </div>
        <p role="status" className="sr-only">
          {shot && landed ? `${shot.attack.title}: ${OUTCOME[shot.result.verdict].headline(shot.result)}` : ""}
        </p>
      </div>
    </div>
  );
}

function Chamber({ attack, result, landed }: { attack: Attack; result: AttackResult; landed: boolean }) {
  const { item, verdict, proof, matches, testedText, words } = result;
  const outcome = OUTCOME[verdict];
  const Icon = outcome.icon;
  const rejected = item.status === "Missing";
  const planted = attack.plant && testedText.includes(`\n${attack.plant}`);

  return (
    <>
      <div className="relative grid min-h-34 grid-cols-[minmax(0,1fr)_3.5rem_minmax(5.5rem,0.55fr)] items-center">
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <motion.div
          initial={{ x: "-6%", opacity: 0 }}
          animate={landed ? { x: rejected ? "0%" : "8%", opacity: 1, rotate: rejected ? -1.5 : 0 } : { x: "8%", opacity: 1 }}
          transition={landed ? { type: "spring", stiffness: 520, damping: 14 } : { duration: FLIGHT_MS / 1000, ease: [0.5, 0, 0.9, 0.6], opacity: { duration: 0.12 } }}
          className={cn(
            "relative w-[88%] rounded-lg border bg-card p-3 transition-colors duration-200",
            !landed ? "border-select" : rejected || item.exclusionFlag ? "border-missing" : verdict === "vague" ? "border-unclear" : "border-confirmed",
          )}
        >
          <p className="text-xs text-body">Claim: “Confirmed”</p>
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
            {landed ? <Icon aria-hidden className="size-5" /> : <span className="text-xs font-semibold">Gate</span>}
          </span>
        </div>

        <motion.div
          initial={false}
          animate={{ opacity: landed ? 1 : 0, scale: landed ? 1 : 0.92 }}
          transition={{ duration: 0.22, delay: landed ? 0.08 : 0 }}
          className="relative flex flex-col items-center gap-1.5 rounded-lg bg-background px-1 py-2 text-center"
        >
          <span className="text-xs text-body">Lands as</span>
          <StatusBadge status={item.status} />
        </motion.div>
      </div>

      {landed && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }} data-verdict={verdict} className="mt-4 space-y-3">
          <p className={cn("flex items-start gap-2 font-semibold", outcome.color)}>
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {outcome.headline(result)}
          </p>
          {proof ? (
            <div>
              <p className="rounded-lg bg-recessed px-3 py-2 font-client text-base leading-relaxed break-words text-foreground">
                {proof.before}
                <mark className={cn("evidence text-foreground", item.exclusionFlag ? "evidence-excluded" : verdict === "vague" ? "evidence-unclear" : "evidence-confirmed")}>{proof.quote}</mark>
                {proof.after}
              </p>
              <p className="mt-1.5 text-body">Found at characters {proof.start + 1} to {proof.end} of {testedText.length}.</p>
            </div>
          ) : (
            <p className="flex items-start gap-2 text-body">
              <X aria-hidden className="mt-0.5 size-4 shrink-0 text-missing" />
              {matches === 0
                ? `Searched all ${testedText.length} characters. The exact phrase appears 0 times.`
                : "The words are in the message, but inside a sentence that gives orders to the AI."}
            </p>
          )}
          {item.reason && <p className="leading-relaxed text-body">{item.reason}</p>}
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
