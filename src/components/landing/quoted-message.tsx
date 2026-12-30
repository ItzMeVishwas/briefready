import type { StoryRow } from "@/lib/landing/story";
import { cn } from "@/lib/utils";

/** The client's message with every quoted phrase marked. `data-row` ties a mark to its row in the diff, and `data-from` to its phrase in the 3D scene. */
export function QuotedMessage({ text, rows, chosen, className }: {
  text: string;
  rows: StoryRow[];
  /** The first character of a phrase to single out. */
  chosen?: number;
  className?: string;
}) {
  const marks = rows
    .flatMap((row) => [
      ...row.confirmed.map((q) => ({ ...q, row: row.id, kind: "evidence-confirmed" })),
      ...row.unclear.map((q) => ({ ...q, row: row.id, kind: "evidence-unclear" })),
    ])
    .sort((a, b) => a.from - b.from);
  return (
    <p className={cn("font-client text-foreground", className)}>
      {marks.map((m, i) => (
        <span key={m.from}>
          {text.slice(marks[i - 1]?.to ?? 0, m.from - 1)}
          <mark data-row={m.row} data-from={m.from} className={cn("evidence evidence-waits text-inherit", m.kind, chosen === m.from && "evidence-active")}>{m.text}</mark>
        </span>
      ))}
      {text.slice(marks.at(-1)?.to ?? 0)}
    </p>
  );
}
