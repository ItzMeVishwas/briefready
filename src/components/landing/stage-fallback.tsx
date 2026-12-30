import type { StoryRow } from "@/lib/landing/story";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { QuotedMessage } from "./quoted-message";

/**
 * The gate as a still picture. It is in the first HTML, stands in when WebGL or motion is off,
 * and stays as the text description when the 3D scene runs.
 */
export function StageFallback({ message, rows, chosen }: { message: string; rows: StoryRow[]; chosen?: number }) {
  return (
    <div className="page-grid h-full items-center py-6 lg:py-2">
      <QuotedMessage text={message} rows={rows} chosen={chosen} className="col-span-12 text-xl leading-[1.6] sm:col-span-5 lg:col-span-4 lg:text-2xl lg:leading-[1.6]" />
      <svg aria-hidden viewBox="0 0 80 300" className="col-span-2 ml-auto h-[min(24rem,100%)] max-sm:hidden lg:col-span-2 lg:-mr-10">
        <path d="M18 26 58 6v268L18 294Z" fill="var(--glass-deep)" stroke="var(--primary)" strokeWidth={1.25} />
        <path d="M18 26 24 28v268L18 294Z" fill="var(--glass-line)" />
        <path d="M30 40 40 35v220L30 260Z" fill="var(--glass-line)" fillOpacity={0.18} />
      </svg>
      <dl className="sheet col-span-12 rounded-sm px-5 py-3 max-sm:mt-6 sm:col-span-5 lg:col-span-6 lg:px-8 lg:py-[clamp(0.25rem,1.6svh,1.25rem)]">
        {rows.map((row) => (
          <div key={row.id} className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-border py-1.5 last:border-b-0 lg:py-[clamp(0.125rem,0.7svh,0.5rem)]">
            <dt className="text-[0.8125rem] text-body">{row.label}</dt>
            <dd className={cn("truncate text-base leading-snug", row.confirmed.length > 0 ? "font-client text-foreground" : "text-missing")}>
              {row.confirmed.map((q) => q.text).join(", ") || TO_BE_CONFIRMED}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
