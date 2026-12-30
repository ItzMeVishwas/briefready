"use client";

import {
  Braces, ClipboardCopy, Eraser, FileCheck2, FileText, GitCompareArrows, MessageSquareText, Moon, PanelLeftOpen, RotateCw, ScanEye, ShieldAlert, ShieldCheck,
  ShieldOff, Sun,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { writeClipboard } from "@/lib/client/clipboard";
import { useCalm, useWide } from "@/lib/client/media";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { switchTheme, useTheme } from "@/lib/client/theme";
import { formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { fingerprint, proofReport } from "@/lib/composer/proof-report";
import { formatQuestions } from "@/lib/composer/questions";
import { resultNote } from "@/lib/composer/result-note";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES, type Sample } from "@/lib/samples";
import type { Telemetry } from "@/lib/schema";
import { openEntry, type HistoryEntry } from "@/lib/workspace/history";
import { briefCitations, readiness } from "@/lib/workspace/readiness";
import { recheckEvidence } from "@/lib/workspace/recheck";
import { hasUnsentDraft, leaveSampleLink } from "@/lib/workspace/sample-link";
import { segmentKind } from "@/lib/workspace/segments";
import { briefDocument, effectiveItems, hasEdits, questionRows, type WorkspaceState } from "@/lib/workspace/state";
import { currentHistory, currentState, dispatch, setHistory, useWorkspace } from "@/lib/workspace/store";
import { Bench } from "./bench";
import { BRIEF_TITLE, BriefPane } from "./brief-pane";
import { ColdStart } from "./cold-start";
import type { Command } from "./command-palette";
import { EvidenceTether, type TetherKind } from "./evidence-tether";
import { MessageEditor, ProofLine } from "./message-editor";
import { Button } from "@/components/ui/button";
import { MESSAGE_TITLE, OriginalPane, ScanningPane } from "./original-pane";
import { Pane, PaneSkeleton } from "./pane";
import type { PipelineProgress } from "./pipeline";
import { ReplyPane } from "./reply-pane";
import { REVIEW_TITLE, ReviewPane, type StatusFilter } from "./review-pane";
import { SampleLink } from "./sample-link";
import { SampleTabs } from "./sample-pills";
import { SlowNotice } from "./slow-notice";
import { Steps, type Step, type StepInfo, type View } from "./steps";
import { TopBar } from "./top-bar";
import { UndoToast } from "./undo-toast";

// Only needed after a click, so they load apart from the first view.
const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette));
const GateInspector = dynamic(() => import("./gate-inspector").then((m) => m.GateInspector));
const InventedDrawer = dynamic(() => import("./invented-drawer").then((m) => m.InventedDrawer));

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

  const wide = useWide() ?? true;
  const theme = useTheme();
  const [step, setStep] = useState<Step>("review");
  /** On a phone the message has a tab of its own, and this is whether it is open. */
  const [reading, setReading] = useState(false);
  /** On a wide screen the message can be put away. Tracing a quote brings it back. */
  const [folded, setFolded] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A request to bring an item into view in one pane, handled after the tab has switched. */
  const [reveal, setReveal] = useState<{ id: string; pane: "message" | "review" | "citation" | "dimension"; focus: boolean } | null>(null);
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
  /** The box has taken the place of the reviewed message. */
  const [editing, setEditing] = useState(false);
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
      citation: `[data-citation="${reveal.id}"]`,
      dimension: `[data-dimension="${reveal.id}"]`,
    }[reveal.pane];
    const target = panes.current?.querySelector<HTMLElement>(selector);
    target?.scrollIntoView({ block: reveal.pane === "dimension" ? "start" : "nearest", behavior: calm ? "auto" : "smooth" });
    if (reveal.focus) (target?.querySelector<HTMLElement>("[data-quote]") ?? target)?.focus({ preventScroll: true });
  }, [reveal, calm]);

  /** The control that started something is often gone the moment it starts, and must not take the focus with it. */
  const keepFocus = (selector?: string) =>
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const target = selector && document.querySelector<HTMLElement>(selector);
      (target || panes.current)?.focus({ preventScroll: true });
    });

  const showStep = (next: Step) => {
    setStep(next);
    setReading(false);
  };
  const showMessage = () => {
    setReading(true);
    setFolded(false);
  };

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
    setEditing(false);
    setError(null);
    setReplaced(unsent ? { state: unsent, by: "sample" } : null);
    resetSelection();
    setStep("review");
    showMessage();
    keepFocus();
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
      showStep("review");
    } catch (problem) {
      if (request.signal.aborted) return;
      setError(problem instanceof ReviewInputError ? problem.message : "The review did not finish. Try again.");
      setEditing(true);
    } finally {
      if (inFlight.current === request) setPending(null);
    }
  };

  const reviewSample = ({ text }: Sample) => {
    const before = currentState();
    dispatch({ type: "draft", text });
    void review(text, hasUnsentDraft(before) ? before : undefined);
  };

  const rerun = () => void review(undefined, undefined, true);

  const edit = () => {
    resetSelection();
    showMessage();
    setEditing(true);
  };
  const closeEditor = () => {
    setEditing(false);
    setError(null);
    keepFocus("[data-edit]");
  };

  const cancel = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setPending(null);
    if (currentState().reviewed) showStep("review");
    // Before a first review the box is back again.
    keepFocus("textarea");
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
    setEditing(false);
    if (replaced.state.reviewed) showStep("brief");
  };

  const openPast = (entry: HistoryEntry) => {
    const before = currentState();
    cancel();
    setReplaced(hasUnsentDraft(before) ? { state: before, by: "history" } : null);
    dispatch({ type: "restore", state: openEntry(before, entry) });
    setRun((n) => n + 1);
    setError(null);
    setEditing(false);
    setSettling(false);
    resetSelection();
    setFilter("all");
    showStep("review");
    leaveSampleLink(entry.reviewed.text);
  };

  const clear = () => {
    // Kept in this tab's memory only. The saved copies are gone at once.
    const before = currentState();
    const history = currentHistory();
    setReplaced(before.reviewed || before.draft.trim() || history.length > 0 ? { state: before, by: "clear", history } : null);
    cancel();
    setSettling(false);
    setEditing(false);
    setError(null);
    setRun(0);
    setFilter("all");
    setXray(false);
    setAttacksStopped(0);
    setOverlay(null);
    resetSelection();
    setFolded(false);
    showStep("review");
    dispatch({ type: "clear" });
    leaveSampleLink(null);
  };

  const jumpTo = (id: string) => {
    setFilter("all");
    showStep("review");
    setReveal({ id, pane: "dimension", focus: false });
  };

  const hoverFromReview = (id: string | null) => {
    setHovered(id);
    if (id) setReveal({ id, pane: "message", focus: false });
  };
  const selectFromReview = (id: string) => {
    setSelected(id);
    showMessage();
    setReveal({ id, pane: "message", focus: false });
  };
  const selectFromMessage = (id: string, move: boolean) => {
    setSelected(id);
    // The item may be hidden by the filter.
    if (filter !== "all" && items.find((i) => i.id === id)?.status !== filter) setFilter("all");
    // From the brief, words that prove a line lead to that line. Everything else is explained in the review.
    const inBrief = step === "brief" && Object.values(briefCitations(state)).flat().some((c) => c.itemId === id);
    if (move && !inBrief) showStep("review");
    else if (move) setReading(false);
    setReveal({ id, pane: inBrief ? "citation" : "review", focus: move });
  };

  const highlighted = hovered ?? selected;
  const tethered = loading ? undefined : items.find((i) => i.id === highlighted && i.span);
  const tetherKind = tethered && (segmentKind({ items: [tethered], vague: null }) as TetherKind);

  const done: PipelineProgress = loading ? 1 : settling ? 2 : reviewed ? 4 : 0;
  const editor = (
    <MessageEditor
      draft={state.draft}
      piiOn={state.piiOn}
      names={state.names}
      proof={proof}
      error={error}
      onChange={(text) => {
        setError(null);
        dispatch({ type: "draft", text });
      }}
      onSubmit={() => void review()}
      onSample={reviewSample}
      onClose={reviewed ? closeEditor : undefined}
      className="flex-1"
    />
  );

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
          { id: "xray", label: `Turn X-Ray ${xray ? "off" : "on"}`, keywords: "highlight risk heat map", icon: ScanEye, run: () => { showMessage(); setXray(!xray); } },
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
    {
      id: "theme",
      label: `Switch to ${theme === "dark" ? "light" : "dark"} theme`,
      keywords: "appearance colour color mode night day",
      icon: theme === "dark" ? Sun : Moon,
      run: () => switchTheme(theme === "dark" ? "light" : "dark"),
    },
    { id: "clear", label: "Clear Session", keywords: "reset delete start over", icon: Eraser, run: clear },
  ];

  const { open, total, questions } = readiness(state);
  const unsettled = items.filter((i) => i.status === "Unclear").length;
  const steps: StepInfo[] = [
    { id: "review", label: "Review", ...(reviewed && !loading && unsettled > 0 && { count: String(unsettled), means: `${unsettled} unclear` }) },
    { id: "brief", label: "Brief", ...(reviewed && !loading && { count: `${total - open}/${total}`, means: `${total - open} of ${total} parts settled` }) },
    { id: "reply", label: "Reply", ...(reviewed && !loading && questions > 0 && { count: String(questions), means: `${questions} questions` }) },
  ];
  const view: View = !wide && reading ? "message" : step;
  const hidden = wide && folded;
  const panelClass =
    "min-h-0 data-[state=inactive]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid lg:rounded-b-xl";

  const message = loading ? (
    <ScanningPane text={pending.text} names={state.names} piiOn={pending.guarded} done={done} />
  ) : editing ? (
    <Pane
      title={MESSAGE_TITLE}
      actions={<Button variant="ghost" onClick={closeEditor} className="h-8 px-2 text-body max-lg:h-10 lg:-mr-2 max-lg:ml-auto">Close</Button>}
      bodyClassName="flex flex-col"
    >
      {editor}
    </Pane>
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
      onEdit={edit}
      onHide={() => {
        setFolded(true);
        keepFocus("[data-show-message]");
      }}
      onHover={setHovered}
      onSelect={selectFromMessage}
    />
  );

  const work = (
    <div className="flex h-full min-h-0 flex-col lg:sheet lg:rounded-xl">
      {wide && (
        <Steps
          steps={steps}
          active={view}
          className="border-b px-3 py-1.5"
          actions={hidden && (
            <Button variant="ghost" data-show-message onClick={() => { setFolded(false); keepFocus("[data-hide]"); }} className="h-9 px-2 text-body">
              <PanelLeftOpen aria-hidden />
              Show Message
            </Button>
          )}
        />
      )}
      <TabsContent forceMount value="review" className={panelClass}>
        {loading ? (
          <Pane work title={REVIEW_TITLE} bodyClassName="py-1"><PaneSkeleton rows={7} /></Pane>
        ) : reviewed && (
          <ReviewPane
            key={run}
            text={reviewed.text}
            items={items}
            vagueTerms={reviewed.response.vagueTerms}
            telemetry={reviewed.response.telemetry}
            attacksStopped={attacksStopped}
            note={
              proof?.state === "same" ? <ResultNote telemetry={reviewed.response.telemetry} />
              : proof && !editing && <ProofLine proof={proof} />
            }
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
            onNext={() => showStep("brief")}
          />
        )}
      </TabsContent>
      <TabsContent forceMount value="brief" className={panelClass}>
        {loading ? (
          <Pane work title={BRIEF_TITLE} bodyClassName="py-1"><PaneSkeleton rows={7} /></Pane>
        ) : reviewed && (
          <BriefPane
            key={run}
            state={state}
            highlighted={highlighted}
            getReport={report}
            onCompare={() => setOverlay("invented")}
            onJump={jumpTo}
            onHover={hoverFromReview}
            onSelect={selectFromReview}
            onNext={() => showStep("reply")}
            onNotice={setNotice}
          />
        )}
      </TabsContent>
      <TabsContent forceMount value="reply" className={panelClass}>
        {loading ? (
          <Pane work title="Reply to the client" bodyClassName="py-1"><PaneSkeleton rows={6} /></Pane>
        ) : reviewed && <ReplyPane key={run} state={state} onHover={hoverFromReview} />}
      </TabsContent>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={null}>
        <SampleLink onRun={reviewSample} />
      </Suspense>
      <main className="relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-[34rem]">
        <TopBar
          piiOn={state.piiOn}
          names={state.names}
          samples={(reviewed || loading) && <SampleTabs draft={state.draft} onSample={reviewSample} />}
          onScreen={loading ? null : (reviewed?.text ?? null)}
          onAttack={() => setOverlay("gate")}
          onPalette={() => setOverlay("palette")}
          onOpen={openPast}
          onClear={clear}
        />
        <p role="status" className="sr-only">
          {loading ? "Reviewing the message" : reviewed ? "Review ready" : ""}
        </p>

        {!reviewed && !loading ? <ColdStart editor={editor} onAttack={() => setOverlay("gate")} /> : (
          <Tabs
            value={view}
            onValueChange={(value) => (value === "message" ? showMessage() : showStep(value as Step))}
            className="min-h-0 flex-1 gap-0"
          >
            {!wide && <Steps steps={[{ id: "message", label: "Message" }, ...steps]} active={view} className="sticky top-0 z-10 border-b bg-background px-2 py-1" />}
            <Bench
              stage={panes}
              hidden={hidden}
              busy={loading}
              message={wide ? <section aria-label={MESSAGE_TITLE} className="h-full min-h-0">{message}</section> : (
                <TabsContent forceMount value="message" className={panelClass}>{message}</TabsContent>
              )}
              work={work}
            >
              {tethered && tetherKind && !hidden && (
                <EvidenceTether key={`${run}-${step}-${tethered.id}-${tetherKind}`} itemId={tethered.id} kind={tetherKind} stage={panes} />
              )}
            </Bench>
          </Tabs>
        )}
        {loading && <SlowNotice onCancel={cancel} />}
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
              className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-lg border border-input bg-popover px-4 py-2.5 font-medium text-foreground lift"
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
  return <span data-result={telemetry.cached ? "saved" : "live"}>{resultNote(telemetry, now)}</span>;
}
