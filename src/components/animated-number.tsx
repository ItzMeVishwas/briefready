const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Rolls each digit to its value, like a counter. Screen readers get the number only. */
export function AnimatedNumber({ value }: { value: number }) {
  const digits = String(value).split("");
  return (
    <>
      {/* Whole pixels, or the digits would sit half a pixel off the words beside them. */}
      <span aria-hidden className="inline-flex h-[1lh] overflow-clip align-bottom tabular-nums [line-height:round(1lh,1px)]">
        {digits.map((digit, i) => (
          // Counted from the right, so the units stay the units when a number grows.
          <span key={digits.length - i} className="flex flex-col transition-transform duration-300 ease-settle" style={{ transform: `translateY(${-Number(digit)}lh)` }}>
            {DIGITS.map((n) => <span key={n} className="h-[1lh]">{n}</span>)}
          </span>
        ))}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}
