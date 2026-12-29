"use client";

import {
  ClipboardCopy, Eraser, FileText, GitCompareArrows, MessageSquareText, ScanEye, ScanSearch, ShieldAlert, ShieldCheck, ShieldOff, X,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { writeClipboard } from "@/lib/client/clipboard";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { formatBrief } from "@/lib/composer/brief";
import { formatQuestions } from "@/lib/composer/questions";
import { DIMENSIONS } from "@/lib/dimensions";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES } from "@/lib/samples";
import { scopeClarity } from "@/lib/workspace/clarity";
import { recheckEvidence } from "@/lib/workspace/recheck";
import { segmentKind } from "@/lib/workspace/segments";
import { briefDocument, effectiveItems, hasEdits, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { currentState, dispatch, useWorkspace } from "@/lib/workspace/store";
import { BriefPane } from "./brief-pane";
import type { Command } from "./command-palette";
import { EvidenceTether, type TetherKind } from "./evidence-tether";
import { Atmosphere } from "./glass";
import { InputBar } from "./input-bar";
import { OriginalPane, ScanningPane } from "./original-pane";
import { Pane, PaneSkeleton } from "./pane";
import { Pipeline, type PipelineProgress } from "./pipeline";
import { AttackButton, ReviewPane, type StatusFilter } from "./review-pane";
import { ActivePill } from "./segmented";
import { TopBar } from "./top-bar";

// Only needed after a click, so they load apart from the first view.
const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette));
const GateInspector = dynamic(() => import("./gate-inspector").then((m) => m.GateInspector));
const InventedDrawer = dynamic(() => import("./invented-drawer").then((m) => m.InventedDrawer));

type Tab = "message" | "review" | "brief";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "message", label: "Message" },
  { id: "review", label: "Review" },
  { id: "brief", label: "Brief" },
];

/** One at a time, so overlays can never stack. */
type OverlayId = "palette" | "gate" | "invented";

/** How long the last two stages stay lit in turn. The results are already on screen by then. */
const SETTLE_MS = 420;

export function Workspace() {
  const state = useWorkspace();
  const { reviewed } = state;
  const items = useMemo(() => effectiveItems(state), [state]);

  const [tab, setTab] = useState<Tab>("message");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A request to bring an item into view in one pane, handled after the tab has switched. */
  const [reveal, setReveal] = useState<{ id: string; pane: "message" | "review"; focus: boolean } | null>(null);
  /** What was sent for the review running now. The box and the PII switch can both change meanwhile. */
  const [pending, setPending] = useState<{ text: string; guarded: boolean } | null>(null);
  const loading = pending !== null;
  const [settling, setSettling] = useState(false);
  /** Counts reviews made in this visit. 0 means the results came from a saved session, so nothing animates in. */
  const [run, setRun] = useState(0);
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [xray, setXray] = useState(false);
  const [attacksStopped, setAttacksStopped] = useState(0);
  const [overlay, setOverlay] = useState<OverlayId | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The edited work that the latest review replaced, until the user brings it back or moves on. */
  const [replaced, setReplaced] = useState<WorkspaceState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const panes = useRef<HTMLDivElement>(null);

  const clarity = useMemo(() => scopeClarity(state), [state]);
  const reviewedText = reviewed?.text ?? "";
  const details = useMemo(() => maskPII(reviewedText, state.names).replacements, [reviewedText, state.names]);
  const draft = useDeferredValue(state.draft);
  const proof = useMemo(
    () => (reviewed ? recheckEvidence(reviewed.text, draft, items) : null),
    [reviewed, draft, items],
  );

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settling]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 2200);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setOverlay((current) => (current === "palette" ? null : "palette"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!reveal) return;
    const selector = reveal.pane === "message" ? `[data-items~="${reveal.id}"]` : `[data-review-item="${reveal.id}"]`;
    const target = panes.current?.querySelector<HTMLElement>(selector);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    if (reveal.focus) target?.querySelector<HTMLElement>("[data-quote]")?.focus({ preventScroll: true });
  }, [reveal]);

  const resetSelection = () => {
    setSelected(null);
    setHovered(null);
    setReveal(null);
  };

  const review = async (text = state.draft) => {
    inFlight.current?.abort();
    const request = new AbortController();
    inFlight.current = request;
    const guarded = state.piiOn;
    setPending({ text, guarded });
    setSettling(false);
    setError(null);
    setReplaced(null);
    resetSelection();
    setTab("message");
    try {
      const response = await requestReview(text, { piiOn: guarded, names: state.names }, undefined, request.signal);
      if (request.signal.aborted) return;
      const before = currentState();
      setReplaced(hasEdits(before) ? before : null);
      dispatch({ type: "reviewed", text, response, guarded });
      setFilter("all");
      setRun((n) => n + 1);
      setSettling(true);
      setTab("review");
    } catch (problem) {
      if (request.signal.aborted) return;
      setError(problem instanceof ReviewInputError ? problem.message : "The review did not finish. Try again.");
    } finally {
      if (inFlight.current === request) setPending(null);
    }
  };

  const reviewSample = ({ text }: (typeof SAMPLES)[number]) => {
    dispatch({ type: "draft", text });
    void review(text);
  };

  const bringBack = () => {
    if (!replaced?.reviewed) return;
    // The box goes back too, so the message and its proof match again.
    dispatch({ type: "restore", state: { ...replaced, draft: replaced.reviewed.text } });
    setReplaced(null);
    resetSelection();
    setFilter("all");
    setSettling(false);
    setTab("brief");
  };

  const clear = () => {
    setReplaced(null);
    inFlight.current?.abort();
    inFlight.current = null;
    setPending(null);
    setSettling(false);
    setError(null);
    setRun(0);
    setFilter("all");
    setXray(false);
    setAttacksStopped(0);
    setOverlay(null);
    resetSelection();
    setTab("message");
    dispatch({ type: "clear" });
  };

  const hoverFromReview = (id: string | null) => {
    setHovered(id);
    if (id) setReveal({ id, pane: "message", focus: false });
  };
  const selectFromReview = (id: string) => {
    setSelected(id);
    setTab("message");
    setReveal({ id, pane: "message", focus: false });
  };
  const selectFromMessage = (id: string, move: boolean) => {
    setSelected(id);
    // The item may be hidden by the filter.
    if (filter !== "all" && items.find((i) => i.id === id)?.status !== filter) setFilter("all");
    if (move) setTab("review");
    setReveal({ id, pane: "review", focus: move });
  };

  const highlighted = hovered ?? selected;
  const tethered = loading ? undefined : items.find((i) => i.id === highlighted && i.span);
  const tetherKind = tethered && (segmentKind({ items: [tethered], vague: null }) as TetherKind);

  const done: PipelineProgress = loading ? 1 : settling ? 2 : reviewed ? 4 : 0;
  const guarded = pending?.guarded ?? reviewed?.guarded ?? state.piiOn;
  const pipeline = <Pipeline done={done} running={loading || settling} piiOn={guarded} />;

  // The gate can be attacked before any review, using whatever is in the box.
  const target = reviewed?.text ?? (state.draft.trim() || SAMPLES[1].text);
  const targetName = SAMPLES.find((s) => s.text === target)?.title ?? "your message";

  const copy = (what: string, text: string) =>
    writeClipboard(text).then(() => setNotice(`${what} copied`), () => setNotice("Copy failed. Use the copy button instead."));

  const commands: Command[] = [
    ...SAMPLES.map((s, i) => ({
      id: s.id,
      label: `Review sample: ${s.title}`,
      keywords: `case ${i + 1} benchmark ${s.description}`,
      icon: MessageSquareText,
      run: () => reviewSample(s),
    })),
    { id: "gate", label: "Try to Break the Gate", keywords: "attack red team hallucination negation injection", icon: ShieldAlert, run: () => setOverlay("gate") },
    {
      id: "pii",
      label: `Turn PII Guard ${state.piiOn ? "off" : "on"}`,
      keywords: "privacy mask email phone name",
      icon: state.piiOn ? ShieldOff : ShieldCheck,
      run: () => dispatch({ type: "pii", on: !state.piiOn }),
    },
    ...(reviewed && !loading
      ? [
          { id: "xray", label: `Turn X-Ray ${xray ? "off" : "on"}`, keywords: "highlight risk heat map", icon: ScanEye, run: () => { setTab("message"); setXray(!xray); } },
          { id: "invented", label: "See What Generic AI Would Invent", keywords: "compare diff hallucination assumptions", icon: GitCompareArrows, run: () => setOverlay("invented") },
          { id: "copy-brief", label: "Copy Brief", keywords: "clipboard markdown", icon: FileText, run: () => void copy("Brief", formatBrief(briefDocument(state))) },
          {
            id: "copy-questions",
            label: `Copy Questions as ${state.format === "email" ? "an email" : "a chat message"}`,
            keywords: "clipboard follow-up client",
            icon: ClipboardCopy,
            run: () => {
              const text = formatQuestions(questionRows(state).filter((q) => q.included), state.format);
              if (text) void copy("Questions", text);
              else setNotice("Tick at least one question first");
            },
          },
        ]
      : []),
    { id: "clear", label: "Clear Session", keywords: "reset delete start over", icon: Eraser, run: clear },
  ];

  const panelClass =
    "min-h-0 max-lg:data-[state=inactive]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid";

  return (
    <MotionConfig reducedMotion="user">
      <Atmosphere />
      <main className="relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-[40rem]">
        <TopBar
          piiOn={state.piiOn}
          names={state.names}
          telemetry={reviewed?.response.telemetry ?? null}
          attacksStopped={attacksStopped}
          loading={loading}
          onPalette={() => setOverlay("palette")}
          onClear={clear}
        />
        <InputBar
          draft={state.draft}
          piiOn={state.piiOn}
          names={state.names}
          compact={loading || Boolean(reviewed)}
          proof={proof}
          pipeline={pipeline}
          loading={loading}
          error={error}
          onChange={(text) => {
            setError(null);
            dispatch({ type: "draft", text });
          }}
          onSubmit={() => void review()}
        />
        <p role="status" className="sr-only">
          {loading ? "Reviewing the message" : reviewed ? "Review ready" : ""}
        </p>

        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="min-h-0 flex-1 gap-0">
          <TabsList variant="line" aria-label="Workspace panes" className="sticky top-0 z-10 w-full gap-1 border-b bg-background/95 px-3 py-1 lg:hidden group-data-horizontal/tabs:h-13">
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} className="after:hidden">
                {tab === t.id && <ActivePill id="tab-pill" />}
                <span className="relative">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          <div
            ref={panes}
            aria-busy={loading}
            className="relative isolate grid min-h-0 flex-1 grid-cols-1 gap-3 px-3 pb-3 max-lg:pt-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,1.2fr)]"
          >
            {tethered && tetherKind && <EvidenceTether key={`${run}-${tethered.id}-${tetherKind}`} itemId={tethered.id} kind={tetherKind} stage={panes} />}
            <TabsContent forceMount value="message" className={panelClass}>
              {loading ? (
                <ScanningPane text={pending.text} names={state.names} piiOn={pending.guarded} done={done} />
              ) : reviewed ? (
                <OriginalPane
                  key={run}
                  text={reviewed.text}
                  items={items}
                  vagueTerms={reviewed.response.vagueTerms}
                  details={details}
                  piiOn={state.piiOn}
                  xray={xray}
                  fresh={run > 0}
                  highlighted={highlighted}
                  onXray={setXray}
                  onHover={setHovered}
                  onSelect={selectFromMessage}
                />
              ) : (
                <Pane title="Original message">
                  <Intro>
                    The client&apos;s message appears here word for word. Vague phrases are marked, each with the risk it
                    creates for you.
                  </Intro>
                  <Button className="mt-5 h-10 px-4 font-semibold max-lg:h-11" onClick={() => reviewSample(SAMPLES[1])}>
                    <ScanSearch aria-hidden />
                    Watch It Review a Salon Request
                  </Button>
                </Pane>
              )}
            </TabsContent>
            <TabsContent forceMount value="review" className={panelClass}>
              {loading ? (
                <Pane title="Review"><PaneSkeleton rows={7} /></Pane>
              ) : reviewed ? (
                <ReviewPane
                  key={run}
                  text={reviewed.text}
                  items={items}
                  engine={reviewed.response.telemetry.engine}
                  clarity={clarity}
                  details={details}
                  piiOn={state.piiOn}
                  proof={proof?.results ?? NO_PROOF_CHANGES}
                  filter={filter}
                  fresh={run > 0}
                  highlighted={highlighted}
                  onFilter={setFilter}
                  onAttack={() => setOverlay("gate")}
                  onHover={hoverFromReview}
                  onSelect={selectFromReview}
                />
              ) : (
                <Pane title="Review" actions={<AttackButton onClick={() => setOverlay("gate")} />}>
                  <Intro>Each of these is marked Confirmed, Unclear or Missing, with the client&apos;s exact words as proof.</Intro>
                  <dl className="mt-4">
                    {DIMENSIONS.map((d) => (
                      <div key={d.id} className="border-b py-2 last:border-b-0">
                        <dt className="font-medium text-foreground">{d.label}</dt>
                        <dd className="text-muted-foreground">{d.hint}</dd>
                      </div>
                    ))}
                  </dl>
                </Pane>
              )}
            </TabsContent>
            <TabsContent forceMount value="brief" className={panelClass}>
              {loading ? (
                <Pane title="Draft brief"><PaneSkeleton rows={6} /></Pane>
              ) : reviewed ? (
                <BriefPane state={state} onCompare={() => setOverlay("invented")} />
              ) : (
                <Pane title="Draft brief">
                  <Intro>
                    You get an editable brief with confirmed facts only, a deliverables checklist, and the questions to
                    send back. Anything not settled reads “To be confirmed”.
                  </Intro>
                </Pane>
              )}
            </TabsContent>
          </div>
        </Tabs>
        <AnimatePresence>
          {replaced && !notice && (
            <motion.div
              key="replaced"
              role="status"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-x-3 bottom-18 z-30 mx-auto flex w-fit items-center gap-1 rounded-lg border border-input bg-popover py-1.5 pr-1.5 pl-4 text-foreground shadow-xl shadow-black/50"
            >
              This review replaced your edits.
              <Button variant="ghost" onClick={bringBack} className="h-9 px-2 text-primary max-lg:h-11">Bring Them Back</Button>
              <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => setReplaced(null)} className="max-lg:size-11">
                <X aria-hidden />
              </Button>
            </motion.div>
          )}
          {notice && (
            <motion.p
              key={notice}
              role="status"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-lg border border-input bg-popover px-4 py-2.5 font-medium text-foreground shadow-xl shadow-black/50"
            >
              {notice}
            </motion.p>
          )}
        </AnimatePresence>
      </main>
      <CommandPalette open={overlay === "palette"} onClose={() => setOverlay((o) => (o === "palette" ? null : o))} commands={commands} />
      <GateInspector
        open={overlay === "gate"}
        onClose={() => setOverlay(null)}
        text={target}
        source={targetName}
        stopped={attacksStopped}
        onStopped={() => setAttacksStopped((n) => n + 1)}
      />
      <InventedDrawer open={overlay === "invented"} onClose={() => setOverlay(null)} state={state} />
    </MotionConfig>
  );
}

const NO_PROOF_CHANGES = {};

const Intro = ({ children }: { children: React.ReactNode }) => (
  <p className="max-w-[55ch] leading-relaxed text-body">{children}</p>
);
