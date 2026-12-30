const LINE = "var(--input)";
const SKY = "var(--primary)";
const ROSE = "var(--missing)";

/** Each path is drawn in this order as the stage scrolls into view. */
const DIAGRAMS = {
  /** The message stays inside the browser with its private part. Only the bracketed token goes out. */
  mask: [
    ["M1 9H161V111H1Z", LINE],
    ["M21 37H141", LINE], ["M21 60H53", LINE], ["M61 60H105", SKY, 3], ["M113 60H141", LINE], ["M21 83H113", LINE],
    ["M83 64V97H141", SKY],
    ["M185 37H305", LINE], ["M185 60H217", LINE], ["M235 51H227V69H235", SKY], ["M261 51H269V69H261", SKY], ["M279 60H305", LINE], ["M185 83H277", LINE],
  ],
  /** A real quote passes through the pane and is measured. A claim with no match stops at it. */
  gate: [
    ["M149 13 171 3V107L149 117Z", SKY],
    ["M1 37H149", LINE], ["M171 37H319", SKY, 3], ["M171 25V49", SKY], ["M318 25V49", SKY],
    ["M1 83H137", ROSE], ["M137 73V93", ROSE, 3],
  ],
  /** Three gaps in the brief, and the question each one becomes. The longest goes first. */
  rank: [
    ["M1 13H21V33H1Z", LINE], ["M1 50H21V70H1Z", LINE], ["M1 87H21V107H1Z", LINE],
    ["M33 23H319", SKY, 3], ["M33 60H219", SKY, 3], ["M33 97H129", SKY, 3],
  ],
  /** The brief goes out whole, and is checked again where it arrives. */
  link: [
    ["M1 9H101V111H1Z", LINE], ["M21 37H81", LINE], ["M21 60H61", SKY, 3], ["M21 83H81", LINE],
    ["M101 60H219", SKY], ["M219 9H319V111H219Z", LINE], ["M243 62 261 78 297 42", SKY, 3],
  ],
} satisfies Record<string, Array<[string, string, number?]>>;

export type StageDiagramName = keyof typeof DIAGRAMS;

/** A line drawing of what a stage does. Decorative: the text beside it says the same. */
export function StageDiagram({ name }: { name: StageDiagramName }) {
  const paths: Array<[string, string, number?]> = DIAGRAMS[name];
  return (
    <svg aria-hidden data-diagram={name} viewBox="0 0 320 120" fill="none" className="mt-8 w-full max-w-80">
      {paths.map(([d, stroke, width = 1.5]) => (
        <path key={d} d={d} pathLength={1} strokeDasharray={1} stroke={stroke} strokeWidth={width} />
      ))}
    </svg>
  );
}
