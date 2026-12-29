"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { requestReview, ReviewInputError } from "@/lib/client/requestReview";
import { DIMENSIONS } from "@/lib/dimensions";
import { effectiveItems } from "@/lib/workspace/state";
import { dispatch, useWorkspace } from "@/lib/workspace/store";
import { BriefPane } from "./brief-pane";
import { InputBar } from "./input-bar";
import { OriginalPane } from "./original-pane";
import { Pane, PaneSkeleton } from "./pane";
import { ReviewPane } from "./review-pane";
import { TopBar } from "./top-bar";

type Tab = "message" | "review" | "brief";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "message", label: "Message" },
  { id: "review", label: "Review" },
  { id: "brief", label: "Brief" },
];

export function Workspace() {
  const state = useWorkspace();
  const { reviewed } = state;
  const items = useMemo(() => effectiveItems(state), [state]);

  const [tab, setTab] = useState<Tab>("message");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  /** A request to bring an item into view in one pane, handled after the tab has switched. */
  const [reveal, setReveal] = useState<{ id: string; pane: "message" | "review"; focus: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);
  const panes = useRef<HTMLDivElement>(null);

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

  const review = async () => {
    inFlight.current?.abort();
    const request = new AbortController();
    inFlight.current = request;
    const text = state.draft;
    setLoading(true);
    setError(null);
    try {
      const response = await requestReview(text, { piiOn: state.piiOn, names: state.names }, undefined, request.signal);
      if (request.signal.aborted) return;
      dispatch({ type: "reviewed", text, response });
      resetSelection();
      setTab("review");
    } catch (problem) {
      if (request.signal.aborted) return;
      setError(problem instanceof ReviewInputError ? problem.message : "The review did not finish. Try again.");
    } finally {
      if (inFlight.current === request) setLoading(false);
    }
  };

  const clear = () => {
    inFlight.current?.abort();
    inFlight.current = null;
    setLoading(false);
    setError(null);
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
    if (move) setTab("review");
    setReveal({ id, pane: "review", focus: move });
  };

  const highlighted = hovered ?? selected;
  const panelClass =
    "min-h-0 max-lg:data-[state=inactive]:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid";

  return (
    <main className="flex min-h-dvh flex-col lg:h-dvh lg:min-h-[40rem]">
      <TopBar
        piiOn={state.piiOn}
        names={state.names}
        telemetry={reviewed?.response.telemetry ?? null}
        loading={loading}
        onClear={clear}
      />
      <InputBar
        draft={state.draft}
        piiOn={state.piiOn}
        names={state.names}
        compact={Boolean(reviewed)}
        stale={Boolean(reviewed) && reviewed?.text !== state.draft}
        loading={loading}
        error={error}
        onChange={(text) => {
          setError(null);
          dispatch({ type: "draft", text });
        }}
        onSubmit={review}
      />
      <p role="status" className="sr-only">
        {loading ? "Reviewing the message" : reviewed ? "Review ready" : ""}
      </p>

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)} className="min-h-0 flex-1 gap-0">
        <TabsList variant="line" aria-label="Workspace panes" className="sticky top-0 z-10 w-full border-b bg-background lg:hidden group-data-horizontal/tabs:h-12">
          {TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>
          ))}
        </TabsList>
        <div
          ref={panes}
          aria-busy={loading}
          className="grid min-h-0 flex-1 gap-px bg-border lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)_minmax(0,1.2fr)]"
        >
          <TabsContent forceMount value="message" className={panelClass}>
            {loading ? (
              <Pane title="Original message"><PaneSkeleton rows={3} /></Pane>
            ) : reviewed ? (
              <OriginalPane
                text={reviewed.text}
                items={items}
                vagueTerms={reviewed.response.vagueTerms}
                highlighted={highlighted}
                onHover={setHovered}
                onSelect={selectFromMessage}
              />
            ) : (
              <Pane title="Original message">
                <Intro>
                  The client&apos;s message appears here word for word. Vague phrases are marked, each with the risk it
                  creates for you.
                </Intro>
              </Pane>
            )}
          </TabsContent>
          <TabsContent forceMount value="review" className={panelClass}>
            {loading ? (
              <Pane title="Review"><PaneSkeleton rows={7} /></Pane>
            ) : reviewed ? (
              <ReviewPane
                items={items}
                engine={reviewed.response.telemetry.engine}
                highlighted={highlighted}
                onHover={hoverFromReview}
                onSelect={selectFromReview}
              />
            ) : (
              <Pane title="Review">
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
              <BriefPane state={state} />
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
    </main>
  );
}

const Intro = ({ children }: { children: React.ReactNode }) => (
  <p className="max-w-[55ch] leading-relaxed text-body">{children}</p>
);
