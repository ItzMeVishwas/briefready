import { DIMENSIONS } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { BRIEF_TITLE, Pane } from "./pane";

/** The sheet before there is anything to write on it: the seven lines every brief has to fill. */
export function BlankBrief({ busy }: { busy?: boolean }) {
  return (
    <Pane paper title={BRIEF_TITLE} toolbar={<p className="flex min-h-8 items-center text-body">{busy ? "Waiting for the checks" : "Seven lines, waiting for a message"}</p>}>
      <dl>
        {DIMENSIONS.map((d, i) => (
          <div key={d.id} className="flex min-h-10 items-center border-b last:border-b-0 max-sm:min-h-14">
            <dt className="text-muted-foreground">{d.label}</dt>
            {busy && (
              <dd aria-hidden className="ml-auto h-2 animate-pulse rounded-full bg-border" style={{ width: `${34 - ((i * 7) % 16)}%`, animationDelay: `${i * 90}ms` }} />
            )}
          </div>
        ))}
      </dl>
      <p className={cn("mt-5 max-w-[42ch] leading-relaxed text-body", busy && "invisible")}>
        A line is filled with words your client wrote. If they never said it, it reads “To be confirmed” and becomes a question for them.
      </p>
    </Pane>
  );
}
