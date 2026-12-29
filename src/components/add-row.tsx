"use client";

import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AddRow({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    onAdd(text);
    setText("");
  };
  return (
    <form onSubmit={submit} className="mt-1 flex items-center gap-2">
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={label}
        placeholder={label}
        className="h-8 flex-1 border-transparent max-lg:h-11 bg-recessed text-foreground dark:border-transparent dark:bg-recessed"
      />
      <Button type="submit" variant="ghost" size="icon" className="max-lg:size-11" aria-label={`${label}: save`} disabled={!text.trim()}>
        <Plus aria-hidden />
      </Button>
    </form>
  );
}
