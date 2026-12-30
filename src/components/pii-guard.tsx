"use client";

import { ShieldCheck, ShieldOff, UserRoundX, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { maskPII, type PiiKind } from "@/lib/pii/masker";
import { suggestNames } from "@/lib/pii/suggest-names";
import { cn } from "@/lib/utils";
import { dispatch } from "@/lib/workspace/store";
import { PiiValue } from "./pii-value";

export function PiiGuard({ on, names }: { on: boolean; names: string[] }) {
  const [name, setName] = useState("");
  const add = (event: FormEvent) => {
    event.preventDefault();
    dispatch({ type: "addName", name });
    setName("");
  };
  const Shield = on ? ShieldCheck : ShieldOff;

  return (
    <div className="flex items-center gap-1">
      <label title="Hides emails and phone numbers before anything is sent" className="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-foreground">
        <Shield aria-hidden className={cn("size-4 max-[379px]:hidden", on ? "text-confirmed" : "text-unclear")} />
        <span className="whitespace-nowrap">PII Guard: {on ? "ON" : "OFF"}</span>
        <Switch
          checked={on}
          onCheckedChange={(checked) => dispatch({ type: "pii", on: checked })}
          aria-label="PII Guard"
        />
      </label>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" className="h-9 px-2 text-body max-lg:h-10" disabled={!on} title="Hide names">
            <UserRoundX aria-hidden className="max-sm:min-[430px]:hidden" />
            <span className="max-xl:hidden">{names.length > 0 ? "Names hidden:" : "Hide names"}</span>
            <span className={cn("max-[429px]:sr-only xl:hidden", names.length === 0 && "lg:max-xl:sr-only")}><span className="sr-only">Hide </span>{names.length > 0 ? "Names:" : "Names"}</span>
            {names.length > 0 && <span>{names.length}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Names to hide" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-4">
          <p className="leading-relaxed text-body">
            Emails and phone numbers are hidden automatically. Add client or company names you also want to keep in
            this browser.
          </p>
          <form onSubmit={add} className="flex gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Name to hide"
              placeholder="Asha Rao"
              className="h-9 flex-1"
            />
            <Button type="submit" className="h-9 px-3" disabled={name.trim().length < 2}>
              Hide name
            </Button>
          </form>
          {names.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Hidden names">
              {names.map((n) => (
                <li key={n} className="flex max-w-full items-center rounded-md border border-border bg-card pl-2 text-foreground">
                  <span className="truncate">{n}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Stop hiding ${n}`}
                    onClick={() => dispatch({ type: "removeName", name: n })}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

const KIND_LABEL: Record<PiiKind, [string, string]> = {
  EMAIL: ["email", "emails"],
  PHONE: ["phone number", "phone numbers"],
  NAME: ["name", "names"],
};

const MAX_CHIPS = 4;

/** Offers to hide what looks like a person's name. The user decides, because a wrong guess would blank out a real word. */
export function NameSuggestions({ text, names }: { text: string; names: string[] }) {
  const found = useMemo(() => suggestNames(text, names), [text, names]);
  if (found.length === 0) return null;
  return (
    <div data-suggested className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-body">
      <UserRoundX aria-hidden className="size-4 shrink-0" />
      <span>Also hide {found.length === 1 ? "this name" : "these names"}?</span>
      {found.map((name) => (
        <Button key={name} variant="outline" onClick={() => dispatch({ type: "addName", name })} aria-label={`Hide the name ${name}`} className="h-7 px-2 max-lg:h-10 max-lg:px-3">
          {name}
        </Button>
      ))}
    </div>
  );
}

/** Says what will be hidden before anything is sent, and shows the exact text that leaves the browser. */
export function PiiPreview({ text, on, names }: { text: string; on: boolean; names: string[] }) {
  const { masked, replacements } = maskPII(text, names);
  if (replacements.length === 0) return null;

  const summary = (Object.keys(KIND_LABEL) as PiiKind[])
    .flatMap((kind) => {
      const count = new Set(replacements.filter((r) => r.kind === kind).map((r) => r.token)).size;
      return count > 0 ? [`${count} ${KIND_LABEL[kind][count === 1 ? 0 : 1]}`] : [];
    })
    .join(", ");

  const unique = replacements.filter((r, i) => replacements.findIndex((o) => o.token === r.token) === i);
  const Shield = on ? ShieldCheck : ShieldOff;
  return (
    <Popover>
      <div className={on ? "flex flex-wrap items-center gap-x-1.5 gap-y-1 text-confirmed" : "flex flex-wrap items-center gap-x-1.5 gap-y-1 text-unclear"}>
        <Shield aria-hidden className="size-4 shrink-0" />
        <span>{on ? `Hidden before sending: ${summary}` : `PII Guard is off. Sent as written: ${summary}`}</span>
        {unique.slice(0, MAX_CHIPS).map((r) => <PiiValue key={r.token} detail={r} hidden={on} />)}
        {unique.length > MAX_CHIPS && <span className="text-body">+{unique.length - MAX_CHIPS} more</span>}
        <PopoverTrigger className="rounded-sm py-1 text-primary underline underline-offset-4">See what is sent</PopoverTrigger>
      </div>
      <PopoverContent align="start" aria-label="Text that will be sent" className="max-h-72 w-96 max-w-[calc(100vw-2rem)] overflow-y-auto p-4">
        <p className="font-client text-base leading-relaxed break-words whitespace-pre-wrap">{on ? masked : text}</p>
      </PopoverContent>
    </Popover>
  );
}
