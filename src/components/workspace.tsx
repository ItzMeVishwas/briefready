"use client";

import {
  Braces, ClipboardCopy, Compass, Eraser, FileCheck2, FileSearch, FileText, GitCompareArrows, MessageSquareText, ListChecks, MessageCircleReply, Moon, PanelLeftOpen, Redo2, RotateCw, ScanEye, ShieldAlert, ShieldCheck,
  ShieldOff, Sun, Undo2,
} from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import dynamic from "next/dynamic";
import { Suspense, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { askOf, refOf } from "@/lib/answers/ask";
import { isReplyLink, openReply } from "@/lib/answers/link";
import { findReview } from "@/lib/answers/receive";
import { answerLink } from "@/lib/client/answer-link";
import { writeClipboard } from "@/lib/client/clipboard";
import { arriveAt, currentGuide, declineGuide, moveGuide, shouldAsk, startGuide, stopGuide, useGuide } from "@/lib/client/guide";
import { takeEarlyPress } from "@/lib/client/early";
import { useCalm, useWide } from "@/lib/client/media";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { switchTheme, useTheme } from "@/lib/client/theme";
import { saveName, yourName } from "@/lib/client/your-name";
import { briefHtml, formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { fingerprint, hider, proofReport } from "@/lib/composer/proof-report";
import { formatQuestions } from "@/lib/composer/questions";
import { resultNote } from "@/lib/composer/result-note";
import { WORKSPACE_GUIDE, type GuideStep } from "@/lib/guide/steps";
import { maskPII } from "@/lib/pii/masker";
import { SAMPLES, type Sample } from "@/lib/samples";
import type { DimensionId } from "@/lib/dimensions";
import type { Span, Telemetry } from "@/lib/schema";
import { scopeClarity } from "@/lib/workspace/clarity";
import { firstParts, glassParts } from "@/lib/workspace/glass";
import type { BriefView } from "@/lib/three/brief-scene";
import { openEntry, type HistoryEntry } from "@/lib/workspace/history";
import { briefCitations, readiness } from "@/lib/workspace/readiness";
import { recheckEvidence } from "@/lib/workspace/recheck";
import { hasUnsentDraft, leaveSampleLink } from "@/lib/workspace/sample-link";
import { segmentKind } from "@/lib/workspace/segments";
import { askedLines, asksByItem, briefDocument, effectiveItems, hasEdits, questionRows, replacedSpans, type SavedAnswer, type WorkspaceState } from "@/lib/workspace/state";
import { currentHistory, currentState, dispatch, setHistory, step as stepBack, useTimeline, useWorkspace } from "@/lib/workspace/store";
import { openPoints } from "@/lib/workspace/walkthrough";
import { AuditDrawer } from "./audit-drawer";
import { Bench } from "./bench";
import { BRIEF_TITLE, BriefPane } from "./brief-pane";
import { ColdStart } from "./cold-start";
import type { Command } from "./command-palette";
import { EvidenceTether, type TetherKind } from "./evidence-tether";
import { MessageEditor, ProofLine } from "./message-editor";
import { Button } from "@/components/ui/button";
import { GlassBrief } from "./glass-brief";
import { GuideOffer } from "./guide-offer";
import { MESSAGE_TITLE, OriginalPane, ScanningPane } from "./original-pane";
import { ScopeStack } from "./scope-stack";
import { Pane, PaneSkeleton } from "./pane";
import type { PipelineProgress } from "./pipeline";
import type { Received } from "./received-answers";
import { ReplyPane } from "./reply-pane";
import { REVIEW_TITLE, ReviewPane, type StatusFilter } from "./review-pane";
import { CheckLink, SampleLink } from "./sample-link";
import { SampleTabs } from "./sample-pills";
import { SlowNotice } from "./slow-notice";
import { Steps, type Step, type StepInfo, type View } from "./steps";
import { TopBar } from "./top-bar";
import { UndoToast } from "./undo-toast";
import { Walkthrough } from "./walkthrough";

// Only needed after a click, so they load apart from the first view.
const CommandPalette = dynamic(() => import("./command-palette").then((m) => m.CommandPalette));
const GateInspector = dynamic(() => import("./gate-inspector").then((m) => m.GateInspector));
const ReceivedAnswers = dynamic(() => import("./received-answers").then((m) => m.ReceivedAnswers));
const GuideLayer = dynamic(() => import("./guide-layer").then((m) => m.GuideLayer), { ssr: false });
const InventedDrawer = dynamic(() => import("./invented-drawer").then((m) => m.InventedDrawer));

/** One at a time, so overlays can never stack. */
type OverlayId = "palette" | "gate" | "invented" | "answers" | "audit";

/** What took the user's work away, and the button that brings it back. */
const REPLACED = {
  review: { text: "This review replaced your edits.", button: "Bring Them Back", seconds: 20 },
  sample: { text: "The sample replaced your message.", button: "Bring It Back", seconds: 12 },
  history: { text: "The saved review replaced your message.", button: "Bring It Back", seconds: 12 },
  clear: { text: "Session cleared.", button: "Bring It Back", seconds: 20 },
  answers: { text: "The answers are in the brief.", button: "Take Them Out", seconds: 12 },
};

const STEP_ORDER: Step[] = ["review", "brief", "reply"];

/** How long the last two stages stay lit in turn. The results are already on screen by then. */
const SETTLE_MS = 420;

export function Workspace() {
  const state = useWorkspace();
  const calm = useCalm();
  const { reviewed } = state;
  const items = useMemo(() => effectiveItems(state), [state]);
  const replacedPlaces = useMemo(() => replacedSpans(state), [state]);
  /** Vague words the client has since explained are no longer a risk, so the message stops marking them. */
  const vagueTerms = useMemo(() => {
    const settled = [...replacedPlaces, ...items.flatMap((i) => (i.answer && i.span && i.status === "Confirmed" ? [i.span] : []))];
    return (reviewed?.response.vagueTerms ?? []).filter((t) => !settled.some(([from, to]) => from < t.end && to > t.start));
  }, [reviewed, replacedPlaces, items]);
  const points = useMemo(() => openPoints(state), [state]);
  const asks = useMemo(() => asksByItem(state), [state]);
  const timeline = useTimeline();
  const guide = useGuide();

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
  /** Which open point the walkthrough is on. Null while the whole review is on screen. */
  const [walk, setWalk] = useState<number | null>(null);
  const [xray, setXray] = useState(false);
  const [attacksStopped, setAttacksStopped] = useState(0);
  const [overlay, setOverlay] = useState<OverlayId | null>(null);
  // Another AI's brief is held in memory only, and a cleared session forgets that as well.
  const [cleared, setCleared] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  /** What the client's link brought back. Kept while its window closes, so the window does not go blank. */
  const [received, setReceived] = useState<Received | null>(null);
  /** The work that a new review or a cleared session took away, until the user brings it back or moves on. */
  const [replaced, setReplaced] = useState<{ state: WorkspaceState; by: keyof typeof REPLACED; history?: HistoryEntry[]; name?: string } | null>(null);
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
    // A longer sentence stays for as long as it takes to read.
    const timer = setTimeout(() => setNotice(null), Math.max(2200, notice.length * 65));
    return () => clearTimeout(timer);
  }, [notice]);

  const showStep = (next: Step) => {
    // Whoever finds the next step alone does not need to be asked about a guide.
    if (next !== "review" && shouldAsk()) declineGuide();
    setStep(next);
    setReading(false);
  };
  const showMessage = () => {
    setReading(true);
    setFolded(false);
  };

  const takeBack = (way: "undo" | "redo") => {
    if (loading || !stepBack(way)) return;
    setNotice(way === "undo" ? "Change undone" : "Change made again");
  };
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    const command = (event.ctrlKey || event.metaKey) && !event.altKey;
    const typing = (event.target as HTMLElement).matches("input:not([type=checkbox]):not([type=radio]), textarea");
    if (command && !event.shiftKey && key === "k") {
      setOverlay((current) => (current === "palette" ? null : "palette"));
    } else if (command && (key === "z" || (key === "y" && !event.shiftKey))) {
      // A text field has an undo of its own, and so does an open window.
      if (overlay || !reviewed || typing) return;
      takeBack(key === "y" || event.shiftKey ? "redo" : "undo");
    } else if (event.altKey && !typing && !event.ctrlKey && !event.metaKey && !event.shiftKey && !overlay && reviewed && !loading && /^Digit[1-3]$/.test(event.code)) {
      showStep(STEP_ORDER[Number(event.code.at(-1)) - 1]);
    } else return;
    event.preventDefault();
  });
  useEffect(() => {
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
    if (reveal.focus) (target?.querySelector<HTMLElement>(reveal.pane === "dimension" ? "button" : "[data-quote]") ?? target)?.focus({ preventScroll: true });
  }, [reveal, calm]);

  /** The control that started something is often gone the moment it starts, and must not take the focus with it. */
  const keepFocus = (selector?: string) =>
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const target = selector && document.querySelector<HTMLElement>(selector);
      (target || panes.current)?.focus({ preventScroll: true });
    });

  const resetSelection = () => {
    setWalk(null);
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
    // Whoever pressed the button themselves has done what the first step was about.
    if (currentGuide()?.at === 0) moveGuide(1);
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
      guideBack();
    } finally {
      if (inFlight.current === request) setPending(null);
    }
  };

  /** There is no review after all, so the guide is back at how to get one. */
  const guideBack = () => {
    if (!currentState().reviewed) moveGuide(0);
  };
  const firstStep = () => (currentState().reviewed || inFlight.current ? 1 : 0);
  const showFor = ({ view }: GuideStep) => {
    setWalk(null);
    setEditing(false);
    if (view === "message") {
      setStep("review");
      showMessage();
    } else if (view) showStep(view);
  };
  const beginGuide = () => {
    const first = firstStep();
    if (first === 1) showFor(WORKSPACE_GUIDE[1]);
    startGuide("workspace", first);
  };
  /** A guide that began on the first page goes on here. */
  const arrive = useEffectEvent(() => arriveAt("workspace", firstStep()));
  useEffect(() => {
    // After a sample from the address, or a press the page had to wait for, has started its review.
    const timer = setTimeout(arrive, 60);
    return () => clearTimeout(timer);
  }, []);

  const reviewSample = ({ text }: Sample) => {
    const before = currentState();
    dispatch({ type: "draft", text });
    void review(text, hasUnsentDraft(before) ? before : undefined);
  };

  const rerun = () => void review(undefined, undefined, true);

  /** A button pressed while the code was still loading. The text typed until then is in the box by now. */
  const catchUp = useEffectEvent(() => {
    const pressed = takeEarlyPress();
    if (!pressed || currentState().reviewed || inFlight.current) return;
    const sample = SAMPLES.find((s) => s.id === pressed);
    if (sample) reviewSample(sample);
    else if (currentState().draft.trim()) void review(currentState().draft);
  });
  useEffect(() => {
    const timer = setTimeout(catchUp);
    return () => clearTimeout(timer);
  }, []);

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
    guideBack();
    // Before a first review the box is back again.
    keepFocus("textarea");
  };

  const bringBack = () => {
    if (!replaced) return;
    cancel();
    if (replaced.history) setHistory(replaced.history);
    if (replaced.name) saveName(replaced.name);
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

  /** Opens what a client's link carries, on top of the review it belongs to. */
  const receive = async (packed: string) => {
    const reply = await openReply(packed);
    const onScreen = currentState().reviewed;
    if (reply && !(onScreen && refOf(onScreen.text) === reply.ref)) {
      const entry = findReview(reply.ref, currentHistory());
      if (entry) openPast(entry);
    }
    setReceived({ reply });
    setOverlay("answers");
  };
  const receiveFromAddress = useEffectEvent(() => {
    if (!isReplyLink(location.hash)) return;
    const packed = location.hash;
    // Taken out of the address, so a reload or a copied address does not bring the answers up again.
    history.replaceState(history.state, "", location.pathname + location.search);
    void receive(packed);
  });
  useEffect(() => {
    const first = setTimeout(receiveFromAddress);
    window.addEventListener("hashchange", receiveFromAddress);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", receiveFromAddress);
    };
  }, []);
  const addAnswers = (answers: Array<Omit<SavedAnswer, "id">>) => {
    const before = currentState();
    dispatch({ type: "answers", answers });
    setOverlay(null);
    resetSelection();
    setFilter("all");
    showStep("brief");
    setReplaced({ state: before, by: "answers" });
  };

  const clear = () => {
    // Kept in this tab's memory only. The saved copies are gone at once.
    const before = currentState();
    const history = currentHistory();
    stopGuide();
    setReplaced(before.reviewed || before.draft.trim() || history.length > 0 ? { state: before, by: "clear", history, name: yourName() } : null);
    saveName("");
    cancel();
    setSettling(false);
    setEditing(false);
    setError(null);
    setRun(0);
    setFilter("all");
    setXray(false);
    setAttacksStopped(0);
    setOverlay(null);
    setCleared((n) => n + 1);
    resetSelection();
    setFolded(false);
    showStep("review");
    dispatch({ type: "clear" });
    leaveSampleLink(null);
  };

  const jumpTo = (id: string) => {
    setWalk(null);
    setFilter("all");
    setSelected(items.find((i) => i.dimension === id)?.id ?? null);
    showStep("review");
    setReveal({ id, pane: "dimension", focus: true });
  };

  const walkTo = (at: number) => {
    setWalk(at);
    setSelected(null);
    setHovered(null);
    const point = points[at];
    if (point?.quote) setReveal({ id: point.id, pane: "message", focus: false });
  };
  const startWalk = () => {
    showStep("review");
    walkTo(Math.max(0, points.findIndex((p) => p.decision === "open")));
  };
  const closeWalk = () => {
    setWalk(null);
    keepFocus("[data-walk]");
  };

  /** Words the user picked. They are shown where they landed, because the gate may have marked them down. */
  const addWords = (dimension: DimensionId, span: Span) => {
    const id = `pick-${state.nextId}`;
    dispatch({ type: "cite", dimension, span });
    setWalk(null);
    setFilter("all");
    showStep("review");
    if (!currentState().cited.some((c) => c.id === id)) return setNotice("These words are already there");
    setSelected(id);
    setReveal({ id, pane: "review", focus: true });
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
    if (move) setWalk(null);
    // From the brief, words that prove a line lead to that line. Everything else is explained in the review.
    const inBrief = step === "brief" && Object.values(briefCitations(state)).flat().some((c) => c.itemId === id);
    if (move && !inBrief) showStep("review");
    else if (move) setReading(false);
    setReveal({ id, pane: inBrief ? "citation" : "review", focus: move });
  };

  const highlighted = hovered ?? (walk !== null && step === "review" && points[walk]?.quote ? points[walk].id : selected);
  /** The part of the brief being looked at or decided. */
  const looked = (walk !== null && step === "review" ? points[walk] : items.find((i) => i.id === highlighted))?.dimension ?? null;
  const glass = useMemo(
    (): BriefView => ({ parts: loading ? firstParts(null, []) : glassParts(state), current: loading ? null : looked, reading: loading, closed: true }),
    [loading, state, looked],
  );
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
      onAudit={reviewed ? undefined : () => setOverlay("audit")}
      className={reviewed ? "flex-1" : "max-lg:shrink-0 lg:flex-1"}
    />
  );

  // The gate can be attacked before any review, using whatever is in the box.
  const target = reviewed?.text ?? (state.draft.trim() || SAMPLES[1].text);
  const targetName = SAMPLES.find((s) => s.text === target)?.title ?? "your message";

  const report = async () => proofReport(state, await fingerprint(state));
  const copy = (what: string, text: string | Promise<string>, html?: string, note = "") =>
    writeClipboard(text, html).then(() => setNotice(`${what} copied${note}`), () => setNotice("Copy failed. Use the copy button instead."));

  const commands: Command[] = [
    ...SAMPLES.map((s, i) => ({
      id: s.id,
      label: `Review sample: ${s.title}`,
      keywords: `case ${i + 1} benchmark ${s.description}`,
      icon: MessageSquareText,
      run: () => reviewSample(s),
    })),
    { id: "guide", label: "Show Me Around", keywords: "guide tour help how to start walkthrough learn", icon: Compass, run: beginGuide },
    { id: "gate", label: "Try to Break the Gate", keywords: "attack red team hallucination negation injection", icon: ShieldAlert, run: () => setOverlay("gate") },
    { id: "audit", label: "Check Another AI\u2019s Brief", keywords: "chatgpt gemini claude compare paste audit invented verify", icon: FileSearch, run: () => setOverlay("audit") },
    {
      id: "pii",
      label: `Turn PII Guard ${state.piiOn ? "off" : "on"}`,
      keywords: "privacy mask email phone name",
      icon: state.piiOn ? ShieldOff : ShieldCheck,
      run: () => dispatch({ type: "pii", on: !state.piiOn }),
    },
    ...(reviewed && !loading
      ? [
          ...(points.some((p) => p.decision === "open") ? [{ id: "walk", label: "Decide the open points", keywords: "walkthrough guide next one at a time missing unclear", icon: ListChecks, run: startWalk }] : []),
          ...(timeline.past.length > 0 ? [{ id: "undo", label: "Undo the last change", keywords: "back revert ctrl z", icon: Undo2, run: () => takeBack("undo") }] : []),
          ...(timeline.future.length > 0 ? [{ id: "redo", label: "Redo the change", keywords: "again forward ctrl y", icon: Redo2, run: () => takeBack("redo") }] : []),
          { id: "xray", label: `Turn X-Ray ${xray ? "off" : "on"}`, keywords: "highlight risk heat map", icon: ScanEye, run: () => { showMessage(); setXray(!xray); } },
          {
            id: "answers",
            label: "Add the client\u2019s answers",
            keywords: "reply paste link received response",
            icon: MessageCircleReply,
            run: () => {
              showStep("reply");
              requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-paste-answers]")?.focus());
            },
          },
          { id: "invented", label: "Generic AI Diff", keywords: "see what generic ai would invent compare hallucination assumptions", icon: GitCompareArrows, run: () => setOverlay("invented") },
          { id: "rerun", label: "Re-run Live", keywords: "again fresh new answer bypass saved cache ai", icon: RotateCw, run: rerun },
          { id: "copy-report", label: "Copy Proof Report", keywords: "clipboard markdown audit evidence sha fingerprint verify", icon: FileCheck2, run: () => void copy("Proof report", report()) },
          { id: "copy-markdown", label: "Copy as Markdown", keywords: "clipboard export document notion quotes scope", icon: FileText, run: () => void copy("Markdown", briefMarkdown(state)) },
          { id: "copy-json", label: "Copy JSON Receipt", keywords: "clipboard export software data offsets", icon: Braces, run: () => void copy("JSON receipt", fingerprint(state).then((hash) => jsonReceipt(state, hash))) },
          { id: "copy-brief", label: "Copy Brief", keywords: "clipboard text", icon: FileText, run: () => {
            const text = formatBrief(briefDocument(state));
            void copy("Brief", text, briefHtml(briefDocument(state)), hider(state)(text) === text ? "" : ", with the details PII Guard hides");
          } },
          {
            id: "copy-questions",
            label: `Copy Questions as ${state.format === "email" ? "an email" : "a chat message"}`,
            keywords: "clipboard follow-up client",
            icon: ClipboardCopy,
            run: () => {
              const write = (link: string | null) => formatQuestions(questionRows(state).filter((q) => q.included), state.format, state.tone, askedLines(state), link, yourName());
              if (write(null)) void copy("Questions", state.withLink ? answerLink(askOf(state)).then(write) : write(null));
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
  const unsettled = points.filter((p) => p.decision === "open").length;
  const steps: StepInfo[] = [
    { id: "review", label: "Review", ...(reviewed && !loading && unsettled > 0 && { count: String(unsettled), means: `${unsettled} open points` }) },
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
      vagueTerms={vagueTerms}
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
      onAdd={addWords}
    />
  );
  /** The brief so far stands in the room a short message leaves under it. */
  const scope = !editing && (reviewed || loading) && (
    <GlassBrief
      label="Scope so far"
      view={glass}
      onJump={loading ? undefined : jumpTo}
      fallback={reviewed && !loading && <ScopeStack clarity={scopeClarity(state)} current={looked} fresh={run > 0} onJump={jumpTo} />}
      className="mx-1 max-lg:hidden lg:flex-1"
    />
  );

  const work = (
    <div className="flex h-full min-h-0 flex-col lg:sheet lg:rounded-xl">
      {wide && (
        <Steps
          steps={steps}
          active={view}
          className="border-b px-3 py-1.5"
          actions={reviewed && !loading && (
            <>
              {hidden && (
                <Button variant="ghost" data-show-message onClick={() => { setFolded(false); keepFocus("[data-hide]"); }} className="h-9 px-2 text-body">
                  <PanelLeftOpen aria-hidden />
                  Show Message
                </Button>
              )}
              <Button variant="ghost" size="icon" data-undo-edit aria-label="Undo" title="Undo (Ctrl+Z)" disabled={timeline.past.length === 0} onClick={() => takeBack("undo")} className="text-body"><Undo2 aria-hidden /></Button>
              <Button variant="ghost" size="icon" data-redo-edit aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={timeline.future.length === 0} onClick={() => takeBack("redo")} className="text-body"><Redo2 aria-hidden /></Button>
            </>
          )}
        />
      )}
      <TabsContent forceMount value="review" data-guide={loading ? undefined : "review"} className={panelClass}>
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
            replaced={replacedPlaces}
            asks={asks}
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
            open={unsettled}
            onChangeMessage={edit}
            onWalk={startWalk}
            onAdd={addWords}
            walkthrough={walk !== null && (
              <Walkthrough
                points={points}
                asks={questions}
                text={reviewed?.text ?? ""}
                details={details}
                piiOn={state.piiOn}
                at={walk}
                calm={calm !== false}
                onAt={walkTo}
                onClose={closeWalk}
                onBrief={() => showStep("brief")}
                onReply={() => showStep("reply")}
              />
            )}
          />
        )}
      </TabsContent>
      <TabsContent forceMount value="brief" data-guide="brief" className={panelClass}>
        {loading ? (
          <Pane work title={BRIEF_TITLE} bodyClassName="py-1"><PaneSkeleton rows={7} /></Pane>
        ) : reviewed && (
          <BriefPane
            key={run}
            state={state}
            showing={step === "brief" && overlay === null}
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
      <TabsContent forceMount value="reply" data-guide="reply" className={panelClass}>
        {loading ? (
          <Pane work title="Reply to the client" bodyClassName="py-1"><PaneSkeleton rows={6} /></Pane>
        ) : reviewed && <ReplyPane key={run} state={state} onHover={hoverFromReview} onReply={(packed) => void receive(packed)} onBrief={() => showStep("brief")} />}
      </TabsContent>
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <Suspense fallback={null}>
        <SampleLink onRun={reviewSample} />
        <CheckLink onOpen={() => setOverlay("audit")} />
      </Suspense>
      {unsettled > 0 && !loading && step === "review" && walk === null && (
        <button
          type="button"
          onClick={startWalk}
          className="sr-only z-50 rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-2.5"
        >
          Skip to the open points
        </button>
      )}
      <main className="relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-[34rem] lg:overflow-clip">
        <TopBar
          piiOn={state.piiOn}
          names={state.names}
          samples={(reviewed || loading) && <SampleTabs draft={state.draft} onSample={reviewSample} />}
          onScreen={loading ? null : (reviewed?.text ?? null)}
          onAttack={() => setOverlay("gate")}
          onAudit={() => setOverlay("audit")}
          onPalette={() => setOverlay("palette")}
          onOpen={openPast}
          onClear={clear}
          onGuide={beginGuide}
        />
        {reviewed && !loading && step === "review" && walk === null && <GuideOffer onStart={beginGuide} className="max-sm:bottom-32 max-lg:bottom-20 lg:bottom-5 lg:left-5" />}
        <p role="status" className="sr-only">
          {loading ? "Reviewing the message" : reviewed ? "Review ready" : ""}
        </p>

        {!reviewed && !loading ? <ColdStart editor={editor} draft={state.draft} names={state.names} onAttack={() => setOverlay("gate")} onGuide={beginGuide} /> : (
          <Tabs
            value={view}
            onValueChange={(value) => (value === "message" ? showMessage() : showStep(value as Step))}
            className="min-h-0 flex-1 gap-0"
          >
            {!wide && <Steps steps={[{ id: "message", label: "Message" }, ...steps]} active={view} className="sticky top-0 z-10 border-b bg-background px-2 py-1" />}
            <Bench
              stage={panes}
              reading={view === "message"}
              hidden={hidden}
              busy={loading}
              message={wide ? <section aria-label={MESSAGE_TITLE} data-guide="original" className="flex h-full min-h-0 flex-col">{message}{scope}</section> : (
                <TabsContent forceMount value="message" data-guide="original" className={panelClass}>{message}{scope}</TabsContent>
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
              className="fixed inset-x-0 bottom-28 z-50 mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-lg max-lg:bottom-32 border border-input bg-popover px-4 py-2.5 font-medium text-foreground lift"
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
      <ReceivedAnswers
        received={overlay === "answers" ? received : null}
        state={state}
        matches={Boolean(received?.reply && reviewed && refOf(reviewed.text) === received.reply.ref)}
        onAdd={addAnswers}
        onClose={() => setOverlay(null)}
      />
      {guide?.page === "workspace" && (
        <GuideLayer
          steps={WORKSPACE_GUIDE}
          guide={guide}
          calm={calm !== false}
          waiting={loading}
          paused={overlay !== null}
          nextLabel={state.draft.trim() ? "Review This Message" : undefined}
          onNext={() => {
            if (currentState().draft.trim()) void review(currentState().draft);
            else reviewSample(SAMPLES[1]);
            return true;
          }}
          onShow={showFor}
          onEnd={(finished) => {
            if (finished) setNotice("That is all. The compass starts the guide again");
            keepFocus();
          }}
        />
      )}
      <InventedDrawer open={overlay === "invented"} onClose={() => setOverlay(null)} onAudit={() => setOverlay("audit")} state={state} />
      <AuditDrawer
        key={cleared}
        open={overlay === "audit"}
        onClose={() => setOverlay(null)}
        reviewed={reviewed?.text ?? null}
        source={targetName}
        draft={state.draft}
        onReview={(text) => {
          setOverlay(null);
          dispatch({ type: "draft", text });
          void review(text);
        }}
        pii={{ on: state.piiOn, names: state.names }}
        added={state.questions.added.map((q) => q.text)}
        onAsk={reviewed && !loading ? (question) => dispatch({ type: "addQuestion", ...question }) : null}
      />
    </MotionConfig>
  );
}

const NO_PROOF_CHANGES = {};

/** The age is read once, when the answer appears. */
function ResultNote({ telemetry }: { telemetry: Telemetry }) {
  const [now] = useState(() => new Date());
  return <span data-result={telemetry.cached ? "saved" : "live"}>{resultNote(telemetry, now)}</span>;
}
