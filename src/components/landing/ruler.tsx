import { rulerPath } from "@/lib/landing/ruler";
import { cn } from "@/lib/utils";

const TONE = { confirmed: "var(--confirmed)", unclear: "var(--unclear)", missing: "var(--missing)" } as const;
const HEIGHT = 24;

export interface RulerSpan {
  from: number;
  to: number;
  tone: keyof typeof TONE;
}

/** The message as a measuring strip: one tick for each character, coloured where a quote sits. */
export function Ruler({ text, spans, window, className }: {
  text: string;
  spans: RulerSpan[];
  /** A stretch to bracket, as character offsets. */
  window?: readonly [number, number] | null;
  className?: string;
}) {
  const id = spans.map((s) => s.from).join("-");
  return (
    <svg aria-hidden data-ruler viewBox={`0 0 ${text.length} ${HEIGHT}`} preserveAspectRatio="none" className={cn("block w-full overflow-visible", className)}>
      {window && <rect x={window[0]} y={-3} width={window[1] - window[0]} height={HEIGHT + 6} fill="var(--primary)" fillOpacity={0.12} stroke="var(--primary)" strokeOpacity={0.7} vectorEffect="non-scaling-stroke" />}
      <path d={rulerPath(text, HEIGHT)} stroke="var(--input)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
      {spans.map((s) => (
        <path
          key={`${id}-${s.from}`}
          d={rulerPath(text.slice(s.from - 1, s.to), HEIGHT)}
          transform={`translate(${s.from - 1} 0)`}
          stroke={TONE[s.tone]}
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
