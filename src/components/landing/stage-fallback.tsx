import type { StoryRow } from "@/lib/landing/story";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import { cn } from "@/lib/utils";
import { QuotedMessage } from "./quoted-message";

/**
 * The gate as a still picture. It is in the first HTML, stands in when WebGL or motion is off,
 * and stays as the text description when the 3D scene runs.
 */
export function StageFallback({ message, rows }: { message: string; rows: StoryRow[] }) {
  return (
    <div className="page-grid h-full items-center py-6">
      <QuotedMessage text={message} rows={rows} className="col-span-12 text-xl leading-[1.6] sm:col-span-5 lg:col-span-4 lg:text-2xl lg:leading-[1.6]" />
      <svg aria-hidden viewBox="0 0 80 300" className="col-span-2 mx-auto h-[min(20rem,100%)] max-sm:hidden lg:col-span-2">
        <path d="M18 26 58 6v268L18 294Z" fill="#0F172A" stroke="#38BDF8" strokeWidth={1.25} />
        <path d="M18 26 24 28v268L18 294Z" fill="#38BDF8" fillOpacity={0.5} />
        <path d="M24 28 64 8v268L24 296Z" fill="none" stroke="#38BDF8" strokeOpacity={0.45} />
      </svg>
      <dl className="col-span-12 max-sm:mt-6 sm:col-span-5 lg:col-span-6">
        {rows.map((row) => (
          <div key={row.id} className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-baseline gap-x-3 border-b border-border py-1.5">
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
