import { DIMENSIONS } from "@/lib/dimensions";

/** The brief before there is anything to write in it: the seven lines every brief has to fill. */
export function BlankBrief() {
  return (
    <section aria-labelledby="blank-brief" className="sheet flex h-full min-h-0 flex-col overflow-y-auto rounded-xl px-6 py-5">
      <h2 id="blank-brief" className="text-lg font-semibold tracking-tight">Project brief</h2>
      <dl className="mt-3">
        {DIMENSIONS.map((d) => (
          <div key={d.id} className="flex min-h-[clamp(2.25rem,6.4svh,3.25rem)] items-center border-b last:border-b-0">
            <dt className="text-muted-foreground">{d.label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-5 max-w-[42ch] leading-relaxed text-body">
        A line is filled with words your client wrote. If they never said it, it reads “To be confirmed” and becomes a question for them.
      </p>
    </section>
  );
}
