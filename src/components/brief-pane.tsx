"use client";

import { ArrowRight, Braces, ChevronDown, FileCheck2, FileText, GitCompareArrows, Link2, Quote, type LucideIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { writeClipboard } from "@/lib/client/clipboard";
import { briefLink, NoLink } from "@/lib/client/share-link";
import { briefHtml, formatBrief } from "@/lib/composer/brief";
import { briefMarkdown, jsonReceipt } from "@/lib/composer/exports";
import { fingerprint, hider } from "@/lib/composer/proof-report";
import type { DimensionId } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { changedLines } from "@/lib/workspace/changed-lines";
import { scopeClarity } from "@/lib/workspace/clarity";
import { briefCitations, readiness, type Citation } from "@/lib/workspace/readiness";
import { briefDocument, briefRows, checklistRows, checklistTag, type WorkspaceState } from "@/lib/workspace/state";
import { dispatch } from "@/lib/workspace/store";
import { AddRow } from "./add-row";
import { ClarityRing } from "./clarity-ring";
import { CopyButton } from "./copy-button";
import { EditableText } from "./editable-text";
import { ListRow, ListSection } from "./list-section";
import { Pane } from "./pane";
import { AddedByYou, ClientsAnswer, SettledByYou, ToBeConfirmedBadge } from "./status-badge";

export const BRIEF_TITLE = "Project brief";

export function BriefPane({ state, showing, highlighted, getReport, onCompare, onJump, onHover, onSelect, onNext, onNotice }: {
  state: WorkspaceState;
  /** Whether it can be seen now: this step is open, and nothing lies over it. */
  showing: boolean;
  highlighted: string | null;
  getReport: () => Promise<string>;
  onCompare: () => void;
  onJump: (id: DimensionId) => void;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onNext: () => void;
  onNotice: (text: string) => void;
}) {
  const brief = useMemo(() => briefRows(state), [state]);
  const checklist = useMemo(() => checklistRows(state), [state]);
  const tagOf = useMemo(() => checklistTag(state), [state]);
  const cited = useMemo(() => briefCitations(state), [state]);
  const verdict = useMemo(() => readiness(state), [state]);
  const clarity = useMemo(() => scopeClarity(state), [state]);
  const text = useMemo(() => formatBrief(briefDocument(state)), [state]);
  /** PII Guard hides details from the AI. The user's own copy has them, and says so. */
  const hasDetails = useMemo(() => hider(state)(text) !== text, [state, text]);
  // Decisions and answers rewrite lines while the brief is out of sight. Coming back, the reader is shown which ones.
  // Nobody is shown a change on their first look, or one they wrote themselves.
  const [look, setLook] = useState({ showing, seen: showing ? brief : null, changed: [] as string[] });
  if (look.showing !== showing) {
    const changed = showing && look.seen ? changedLines(look.seen, brief.filter(({ id }) => state.briefEdits[id] === undefined)) : [];
    setLook({ showing, seen: showing ? look.seen : brief, changed });
  }

  return (
    <Pane
      work
      title={BRIEF_TITLE}
      toolbar={
        <div data-ready={verdict.ready} className="flex w-full flex-wrap items-center gap-x-2">
          <ClarityRing clarity={clarity} onJump={onJump} />
          {/* The count beside it already says what is open, so only the good news needs words. The rules can miss a detail, so they promise less. */}
          <p role="status" className="text-body">{verdict.ready && (verdict.byRules ? "Check it against the message" : "Ready to price")}</p>
          <Button variant="ghost" onClick={onCompare} aria-label="Generic AI Diff: see what generic AI would invent" className="-mr-2 ml-auto h-9 px-2 text-body max-lg:h-10">
            <GitCompareArrows aria-hidden />
            Generic AI Diff
          </Button>
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <CopyButton label="Copy Brief" getText={() => text} getHtml={() => briefHtml(briefDocument(state))} />
          <ExportMenu state={state} hides={hasDetails} getReport={getReport} onNotice={onNotice} />
          <Button variant="ghost" onClick={onNext} className="ml-auto h-9 px-3 text-primary max-lg:h-11 max-sm:px-2">
            {verdict.questions > 0 ? <span><span className="max-sm:sr-only">Ask {verdict.questions} </span>{verdict.questions === 1 ? "Question" : "Questions"}</span> : "Write the Reply"}
            <ArrowRight aria-hidden />
          </Button>
          {hasDetails && <p data-real-details className="basis-full text-sm text-body">Copy Brief shows the details PII Guard hides. Everything under Export keeps them hidden.</p>}
        </div>
      }
      bodyClassName="@container"
    >
      <dl className="max-w-[60rem]">
        {brief.map((row) => {
          const proofs = cited[row.id];
          const lines = proofs.length > 0 ? row.text.split("\n") : undefined;
          const count = row.text.split("\n").filter((l) => l.trim()).length;
          return (
          <div
            key={row.id}
            data-tether-row
            data-changed={look.changed.includes(row.id) || undefined}
            className="just-changed -mx-2 grid items-start gap-x-3 border-b px-2 py-1.5 last:border-b-0 @lg:grid-cols-[9.5rem_minmax(0,1fr)]"
          >
            <dt className="pt-1.5 text-muted-foreground @lg:py-2">{row.label}{look.changed.includes(row.id) && <span className="sr-only">, changed since you last looked</span>}</dt>
            <dd className={cn("-ml-2 min-w-0", lines ? "-mr-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2" : "flex flex-col")}>
              <EditableText
                name={row.label}
                value={row.text}
                startWith={row.unresolved ? "" : row.text}
                multiline
                lines={lines}
                onSave={(text) => dispatch({ type: "editBrief", id: row.id, text })}
                className="w-full text-base leading-relaxed"
              >
                {row.unresolved ? <ToBeConfirmedBadge /> : row.text}
              </EditableText>
              {proofs.map((c) => (
                <CitationLink key={c.itemId} citation={c} active={highlighted === c.itemId} onHover={onHover} onSelect={onSelect} />
              ))}
              {(row.byUser || row.answers.length > 0) && (
                <div className={cn("flex flex-wrap gap-1.5 px-2 pb-1", lines && "col-span-2")}>
                  {row.answers.length > 0 && <ClientsAnswer question={row.answers.map((a) => a.question).join(" ")} />}
                  {row.added ? <AddedByYou /> : row.byUser && !row.unresolved && <SettledByYou />}
                  {row.added && row.mine.length < count && <span className="self-center text-sm text-muted-foreground">{row.mine.length} of {count} lines</span>}
                </div>
              )}
            </dd>
          </div>
          );
        })}
      </dl>
      <p className="mt-4 max-w-[60ch] leading-relaxed text-muted-foreground">
        Select a line to edit it. The mark beside it opens its proof in the client’s message.
      </p>

      <ListSection
        title="Deliverables checklist"
        onUndo={state.checklist.removed.length > 0 ? () => dispatch({ type: "undoRemoveCheck" }) : undefined}
        className="mt-8 max-w-[44rem]"
      >
        {checklist.length === 0 && <div className="py-1.5"><ToBeConfirmedBadge /></div>}
        <ul>
          {checklist.map((row) => (
            <li key={row.id} className="group/row flex items-start gap-2 py-0.5">
              <Checkbox
                checked={row.done}
                onCheckedChange={() => dispatch({ type: "toggleCheck", id: row.id })}
                aria-label={`Done: ${row.text}`}
                className="mt-2 max-lg:mt-3.5"
              />
              <ListRow
                name={`checklist item: ${row.text}`}
                text={row.text}
                tag={tagOf(row)}
                struck={row.done}
                onSave={(text) => dispatch({ type: "editCheck", id: row.id, text })}
                onRemove={() => dispatch({ type: "removeCheck", id: row.id })}
              />
            </li>
          ))}
        </ul>
        <AddRow label="Add a deliverable" onAdd={(text) => dispatch({ type: "addCheck", text })} />
      </ListSection>
    </Pane>
  );
}

function ExportMenu({ state, hides, getReport, onNotice }: { state: WorkspaceState; /** Whether the brief names somebody that these copies hide. */ hides: boolean; getReport: () => Promise<string>; onNotice: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const kinds: Array<{ name: string; label: string; means: string; icon: LucideIcon; text: () => string | Promise<string> }> = [
    {
      name: "Brief link", label: "Copy Brief Link", icon: Link2, text: () => briefLink(state),
      means: `A read-only page to send. ${state.piiOn ? "What PII Guard hides stays hidden" : "Personal details are included"}`,
    },
    { name: "Markdown", label: "Copy as Markdown", means: `For a document or a ticket${hides ? ". What PII Guard hides stays hidden" : ""}`, icon: FileText, text: () => briefMarkdown(state) },
    { name: "JSON receipt", label: "Copy JSON Receipt", means: `For software, with every position${hides ? ". What PII Guard hides stays hidden" : ""}`, icon: Braces, text: async () => jsonReceipt(state, await fingerprint(state)) },
    { name: "Proof report", label: "Copy Proof Report", means: `How each quote was checked${hides ? ". What PII Guard hides stays hidden" : ""}`, icon: FileCheck2, text: getReport },
  ];
  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-9 px-3 max-lg:h-11">
          Export
          <ChevronDown aria-hidden className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" sideOffset={6} className="w-72 p-1.5">
        {kinds.map(({ name, label, means, icon: Icon, text }) => (
          <DropdownMenuItem
            key={name}
            onSelect={() => void writeClipboard(text()).then(
              () => onNotice(`${name} copied`),
              (error) => onNotice(error instanceof NoLink ? error.message : "The browser did not allow copying. Try once more."),
            )}
            className="items-start gap-2.5 px-2.5 py-2"
          >
            <Icon aria-hidden className="mt-0.5" />
            <span>
              <span className="block font-medium text-foreground">{label}</span>
              <span className="block text-sm text-muted-foreground">{means}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The characters that prove a line. Pointing at it lights the client's words. */
function CitationLink({ citation: { itemId, from, to, line }, active, onHover, onSelect }: {
  citation: Citation;
  active: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <button
      type="button"
      data-citation={itemId}
      style={{ gridRow: line + 1 }}
      onClick={() => onSelect(itemId)}
      onFocus={() => onHover(itemId)}
      onBlur={() => onHover(null)}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(itemId)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(null)}
      className={cn("col-start-2 flex h-[1.625rem] items-center gap-1.5 self-start justify-self-end rounded-md px-1.5 transition-colors hover:bg-selected hover:text-on-selected max-lg:h-11 max-lg:px-2.5 max-lg:mt-0", line === 0 && "mt-1.5", active ? "bg-selected text-on-selected" : "text-confirmed")}
    >
      <Quote aria-hidden className="size-3.5" />
      <span className="sr-only">Proof: characters </span>
      <span className="measure max-sm:sr-only">{from}–{to}</span>
      <span className="sr-only">. Show in the original message</span>
    </button>
  );
}
