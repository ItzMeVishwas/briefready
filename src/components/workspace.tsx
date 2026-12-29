"use client";

import {
  Braces, ClipboardCopy, Eraser, FileCheck2, FileText, GitCompareArrows, MessageSquareText, RotateCw, ScanEye, ShieldAlert, ShieldCheck, ShieldOff,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { writeClipboard } from "@/lib/client/clipboard";
import { useCalm } from "@/lib/client/media";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { fingerprint, proofReport } from "@/lib/composer/proof-report";
import { formatQuestions } from "@/lib/composer/questions";
import { resultNote } from "@/lib/composer/result-note";
import { RULES_ONLY_ENGINE } from "@/lib/fallback/rulesOnly";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES, type Sample } from "@/lib/samples";
import type { Telemetry } from "@/lib/schema";
import { openEntry, type HistoryEntry } from "@/lib/workspace/history";
import { recheckEvidence } from "@/lib/workspace/recheck";
import { hasUnsentDraft, leaveSampleLink } from "@/lib/workspace/sample-link";
import { segmentKind } from "@/lib/workspace/segments";
import { briefDocument, effectiveItems, hasEdits, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { currentHistory, currentState, dispatch, setHistory, useWorkspace } from "@/lib/workspace/store";
import { BriefPane } from "./brief-pane";
import { ColdStart } from "./cold-start";
import type { Command } from "./command-palette";
import { EvidenceTether, type TetherKind } from "./evidence-tether";
import { InputBar } from "./input-bar";
import { OriginalPane, ScanningPane } from "./original-pane";
import { Pane, PaneSkeleton } from "./pane";
import { Pipeline, type PipelineProgress } from "./pipeline";
import { ReviewPane, type StatusFilter } from "./review-pane";
import { SampleLink } from "./sample-link";
import { ActivePill } from "./segmented";
import { TopBar } from "./top-bar";
import { UndoToast } from "./undo-toast";

// Only needed after a click, so they load apart from the first view.
const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette));
const GateInspector = dynamic(() => import("./gate-inspector").then((m) => m.GateInspector));
const DepthScene = dynamic(() => import("./depth-scene").then((m) => m.DepthScene), { ssr: false });
const InventedDrawer = dynamic(() => import("./invented-drawer").then((m) => m.InventedDrawer));

type Tab = "message" | "review" | "brief";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "message", label: "Message" },
  { id: "review", label: "Review" },
  { id: "brief", label: "Brief" },
];

/** One at a time, so overlays can never stack. */
type OverlayId = "palette" | "gate" | "invented";

/** What took the user's work away, and the button that brings it back. */
const REPLACED = {
  review: { text: "This review replaced your edits.", button: "Bring Them Back", seconds: 20 },
  sample: { text: "The sample replaced your message.", button: "Bring It Back", seconds: 12 },
  history: { text: "The saved review replaced your message.", button: "Bring It Back", seconds: 12 },
  clear: { text: "Session cleared.", button: "Bring It Back", seconds: 20 },
};

/** How long the last two stages stay lit in turn. The results are already on screen by then. */
const SETTLE_MS = 420;

export function Workspace() {
  const state = useWorkspace();
  const calm = useCalm();
  const { reviewed } = state;
  const items = useMemo(() => effectiveItems(state), [state]);

  const [tab, setTab] = useState<Tab>("review");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A request to bring an item into view in one pane, handled after the tab has switched. */
  const [reveal, setReveal] = useState<{ id: string; pane: "message" | "review" | "dimension"; focus: boolean } | null>(null);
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
  /** The work that a new review or a cleared session took away, until the user brings it back or moves on. */
  const [replaced, setReplaced] = useState<{ state: WorkspaceState; by: keyof typeof REPLACED; history?: HistoryEntry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const panes = useRef<HTMLDivElement>(null);

  const reviewedText = reviewed?.text ?? "";
  const details = useMemo(() => maskPII(reviewedText, state.names).replacements, [reviewedText, state.names]);
  const deferred = useDeferredValue(state.draft);
  // A page transition holds deferred values back, so text that is the reviewed message is never taken for an edit.
  const draft = state.draft === reviewedText ? reviewedText : deferred;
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
    const selector = {
      message: `[data-items~="${reveal.id}"]`,
      review: `[data-review-item="${reveal.id}"]`,
      dimension: `[data-dimension="${reveal.id}"]`,
    }[reveal.pane];
    const target = panes.current?.querySelector<HTMLElement>(selector);
    target?.scrollIntoView({ block: reveal.pane === "dimension" ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
    if (reveal.focus) target?.querySelector<HTMLElement>("[data-quote]")?.focus({ preventScroll: true });
  }, [reveal, calm]);

  const resetSelection = () => {
    setSelected(null);
    setHovered(null);
    setReveal(null);
  };

  /** `unsent` is the state from before a sample took the place of the user's own text. */
  const review = async (text = state.draft, unsent?: WorkspaceState, live = false) => {
    if (!text.trim()) {
      setError("Paste a client message first, or pick a sample.");
      return;
    }
    inFlight.current?.abort();
    const request = new AbortController();
    inFlight.current = request;
    leaveSampleLink(text);
    const guarded = state.piiOn;
    setPending({ text, guarded });
    setSettling(false);
    setError(null);
    setReplaced(unsent ? { state: unsent, by: "sample" } : null);
    resetSelection();
    setTab("message");
    try {
      const response = await requestReview(text, { piiOn: guarded, names: state.names, live }, undefined, request.signal);
      if (request.signal.aborted) return;
      const before = currentState();
      // The box goes back too, so the message and its proof match again.
      if (!unsent) setReplaced(hasEdits(before) ? { state: { ...before, draft: before.reviewed?.text ?? "" }, by: "review" } : null);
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

  const reviewSample = ({ text }: Sample) => {
    const before = currentState();
    dispatch({ type: "draft", text });
    void review(text, hasUnsentDraft(before) ? before : undefined);
  };

  const rerun = () => {
    void review(undefined, undefined, true);
    // The buttons that start this disappear while it runs, and must not take the focus with them.
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      Array.from(document.querySelectorAll<HTMLElement>("[data-fold]")).find((b) => b.offsetParent)?.focus({ preventScroll: true });
    });
  };

  const cancel = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setPending(null);
    if (currentState().reviewed) setTab("review");
  };

  const bringBack = () => {
    if (!replaced) return;
    cancel();
    if (replaced.history) setHistory(replaced.history);
    dispatch({ type: "restore", state: replaced.state });
    setReplaced(null);
    resetSelection();
    setFilter("all");
    setSettling(false);
    setTab(replaced.state.reviewed ? "brief" : "message");
  };

  const openPast = (entry: HistoryEntry) => {
    const before = currentState();
    cancel();
    setReplaced(hasUnsentDraft(before) ? { state: before, by: "history" } : null);
    dispatch({ type: "restore", state: openEntry(before, entry) });
    setRun((n) => n + 1);
    setError(null);
    setSettling(false);
    resetSelection();
    setFilter("all");
    setTab("review");
    leaveSampleLink(entry.reviewed.text);
  };

  const clear = () => {
    // Kept in this tab's memory only. The saved copies are gone at once.
    const before = currentState();
    const history = currentHistory();
    setReplaced(before.reviewed || before.draft.trim() || history.length > 0 ? { state: before, by: "clear", history } : null);
    cancel();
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
    leaveSampleLink(null);
  };

  const jumpTo = (id: string) => {
    setFilter("all");
    setTab("review");
    setReveal({ id, pane: "dimension", focus: false });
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

  const report = async () => proofReport(state, await fingerprint(state));
  const copy = (what: string, text: string | Promise<string>) =>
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
          { id: "invented", label: "Generic AI Diff", keywords: "see what generic ai would invent compare hallucination assumptions", icon: GitCompareArrows, run: () => setOverlay("invented") },
          { id: "rerun", label: "Re-run Live", keywords: "again fresh new answer bypass saved cache ai", icon: RotateCw, run: rerun },
          { id: "copy-report", label: "Copy Proof Report", keywords: "clipboard markdown audit evidence sha fingerprint verify", icon: FileCheck2, run: () => void copy("Proof report", report()) },
          { id: "copy-markdown", label: "Copy as Markdown", keywords: "clipboard export document notion quotes scope", icon: FileText, run: () => void copy("Markdown", briefMarkdown(state)) },
          { id: "copy-json", label: "Copy JSON Receipt", keywords: "clipboard export software data offsets", icon: Braces, run: () => void copy("JSON receipt", fingerprint(state).then((hash) => jsonReceipt(state, hash))) },
          { id: "copy-brief", label: "Copy Brief", keywords: "clipboard text", icon: FileText, run: () => void copy("Brief", formatBrief(briefDocument(state))) },
          {
            id: "copy-questions",
            label: `Copy Questions as ${state.format === "email" ? "an email" : "a chat message"}`,
            keywords: "clipboard follow-up client",
            icon: ClipboardCopy,
            run: () => {
              const text = formatQuestions(questionRows(state).filter((q) => q.included), state.format, state.tone);
              if (text) void copy("Questions", text);
              else setNotice("Tick at least one question first");
            },
          },
        ]
      : []),
    { id: "clear", label: "Clear Session", keywords: "reset delete start over", icon: Eraser, run: clear },
  ];

  const panelClass =
    "min-h-0 lg:col-span-4 max-lg:data-[state=inactive]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid";

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={null}>
        <SampleLink onRun={reviewSample} />
      </Suspense>
      {calm === false && <DepthScene quiet={Boolean(reviewed) || loading} done={run} stopped={attacksStopped} />}
      <main className="relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-[40rem]">
        <TopBar
          piiOn={state.piiOn}
          names={state.names}
          telemetry={reviewed?.response.telemetry ?? null}
          attacksStopped={attacksStopped}
          loading={loading}
          onScreen={loading ? null : (reviewed?.text ?? null)}
          onAttack={() => setOverlay("gate")}
          onPalette={() => setOverlay("palette")}
          onOpen={openPast}
          onClear={clear}
        />
        <InputBar
          draft={state.draft}
          piiOn={state.piiOn}
          names={state.names}
          compact={loading || Boolean(reviewed)}
          proof={proof}
          pipeline={pipeline}
          note={reviewed && !loading && proof?.state === "same" ? <ResultNote key={run} telemetry={reviewed.response.telemetry} /> : null}
          onRerun={rerun}
          loading={loading}
          error={error}
          onChange={(text) => {
            setError(null);
            dispatch({ type: "draft", text });
          }}
          onSubmit={() => void review()}
          onCancel={cancel}
          onSample={reviewSample}
        />
        <p role="status" className="sr-only">
          {loading ? "Reviewing the message" : reviewed ? "Review ready" : ""}
        </p>

        {!reviewed && !loading ? <ColdStart onAttack={() => setOverlay("gate")} /> : (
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
              className="relative isolate grid min-h-0 flex-1 grid-cols-1 gap-3 px-3 pb-3 max-lg:pt-3 lg:grid-cols-12"
            >
              {tethered && tetherKind && <EvidenceTether key={`${run}-${tethered.id}-${tetherKind}`} itemId={tethered.id} kind={tetherKind} stage={panes} />}
              <TabsContent forceMount value="message" className={panelClass}>
                {loading ? (
                  <ScanningPane text={pending.text} names={state.names} piiOn={pending.guarded} done={done} />
                ) : reviewed && (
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
                )}
              </TabsContent>
              <TabsContent forceMount value="review" className={panelClass}>
                {loading ? (
                  <Pane title="Verified 7-dimension review"><PaneSkeleton rows={7} /></Pane>
                ) : reviewed && (
                  <ReviewPane
                    key={run}
                    text={reviewed.text}
                    items={items}
                    vagueTerms={reviewed.response.vagueTerms}
                    engine={reviewed.response.telemetry.engine}
                    details={details}
                    piiOn={state.piiOn}
                    proof={proof?.results ?? NO_PROOF_CHANGES}
                    filter={filter}
                    fresh={run > 0}
                    highlighted={highlighted}
                    onFilter={setFilter}
                    onHover={hoverFromReview}
                    onSelect={selectFromReview}
                    onRetry={rerun}
                  />
                )}
              </TabsContent>
              <TabsContent forceMount value="brief" className={panelClass}>
                {loading ? (
                  <Pane title="Draft brief & client reply"><PaneSkeleton rows={6} /></Pane>
                ) : reviewed && (
                  <BriefPane
                    key={run}
                    state={state}
                    fresh={run > 0}
                    highlighted={highlighted}
                    getReport={report}
                    onCompare={() => setOverlay("invented")}
                    onJump={jumpTo}
                    onHover={hoverFromReview}
                    onSelect={selectFromReview}
                  />
                )}
              </TabsContent>
            </div>
          </Tabs>
        )}
        <AnimatePresence>
          {replaced && !notice && (
            <UndoToast key={replaced.by} {...REPLACED[replaced.by]} calm={calm !== false} onUndo={bringBack} onDismiss={() => setReplaced(null)} />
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

/** The age is read once, when the answer appears. */
function ResultNote({ telemetry }: { telemetry: Telemetry }) {
  const [now] = useState(() => new Date());
  // Built-in rules get a notice of their own in the review.
  if (telemetry.engine === RULES_ONLY_ENGINE) return null;
  return <span data-result={telemetry.cached ? "saved" : "live"}>{resultNote(telemetry, now)}</span>;
}
