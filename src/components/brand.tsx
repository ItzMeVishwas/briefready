import Link from "next/link";

/** The gate, seen from the side: loose lines on the left, one clean line out on the right. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" className={className}>
      <path d="M2 5.500h4M1.500 10h4.500M3.500 14.500H6" opacity={0.55} />
      <path d="M10 2v16" stroke="var(--primary)" strokeWidth={2.500} />
      <path d="M14 10h4.500" />
    </svg>
  );
}

export function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2 rounded-sm py-1 text-lg font-bold tracking-tight text-foreground">
      <BrandMark className="size-5" />
      BriefReady
    </Link>
  );
}
