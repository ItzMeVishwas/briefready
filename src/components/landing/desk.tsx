"use client";

import { motion, useAnimate, useInView, useScroll, useTransform } from "motion/react";
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useCalm, useWide } from "@/lib/client/media";
import type { GateReading } from "@/lib/landing/story";
import { boxesOf, linesOf, sweep, type Glyph } from "@/lib/landing/sweep";
import { cn } from "@/lib/utils";
import { Ruler, type RulerSpan } from "./ruler";

const TONE = {
  passed: "var(--confirmed)", vague: "var(--unclear)", negated: "var(--missing)", blocked: "var(--missing)", instruction: "var(--missing)",
} as const;
const TICKS = { passed: "confirmed", vague: "unclear", negated: "missing", blocked: "missing", instruction: "missing" } as const;

/** How far the plate reaches past the words, and how far above the message it travels, in pixels. */
const PAD = 7;
const ABOVE = 64;
/** Plain wrapping: a prettier one would break the lines elsewhere as soon as a phrase is marked. */
const WORDS = "text-wrap text-[1.5rem] leading-[1.6] font-client lg:text-[clamp(1.75rem,2.5vw,2.25rem)] lg:leading-[1.55]";

/**
 * The check, as something to watch. The message lies there as a slab of glass, and the claim is a small plate that is
 * moved over it line by line, the way the code reads it. Where the words are, it drops in. Without them it slides off.
 */
export function Desk({ messages, shown, claim, reading, run, mark }: {
  /** They share one place, so changing between them moves nothing below. */
  messages: ReadonlyArray<{ id: string; title: string; text: string }>;
  shown: string;
  claim: string;
  reading: GateReading | null;
  /** Another number for every claim that is picked. Null while typing: then the plate only moves, so nothing is waited for. */
  run: number | null;
  /** The message with the claim marked in it. */
  mark: (text: string, reading: GateReading) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLParagraphElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const [plate, animate] = useAnimate<HTMLDivElement>();
  const played = useRef<number | null>(null);
  const calm = useCalm();
  const wide = useWide();
  const seen = useInView(box, { once: true, amount: 0.7 });
  const [glyphs, setGlyphs] = useState<Glyph[]>([]);
  const [looking, setLooking] = useState(false);
  const { text } = messages.find((m) => m.id === shown) ?? messages[0];
  const span = reading?.span ?? null;
  const boxes = useMemo(() => (span && glyphs.length === text.length ? boxesOf(glyphs, span) : []), [glyphs, span, text]);
  const first = boxes.at(0);

  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "center center"] });
  const lean = useTransform(scrollYProgress, [0, 0.8, 1], wide ? [48, 21.6, 15] : [34, 0, 0]);
  const turn = useTransform(scrollYProgress, [0, 1], wide ? [-24, -11] : [0, 0]);

  // Letters are measured in a copy that is not tilted, because a tilted box has no useful edges.
  useLayoutEffect(() => {
    const words = copy.current!;
    const measure = () => {
      const node = words.firstChild;
      if (!node) return;
      const origin = words.parentElement!.getBoundingClientRect();
      const range = document.createRange();
      setGlyphs(Array.from(text, (_, i) => {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { left, right, top, bottom } = range.getBoundingClientRect();
        return { left: left - origin.left, right: right - origin.left, top: top - origin.top, bottom: bottom - origin.top };
      }));
    };
    const watch = new ResizeObserver(measure);
    watch.observe(words);
    void document.fonts.ready.then(measure);
    return () => watch.disconnect();
  }, [text]);

  const move = useEffectEvent(async (stopped: () => boolean) => {
    const it = plate.current;
    if (!it || !seen || glyphs.length === 0 || calm === null) return;
    const both = [it, shade.current!];
    const quick = { duration: calm ? 0 : 0.28, ease: [0.2, 0.8, 0.2, 1] } as const;
    if (!reading) {
      setLooking(false);
      void animate(both, { opacity: 0 }, quick);
      return;
    }
    const lines = linesOf(glyphs);
    const target = first && { left: first.left - PAD, top: first.top };
    if (!calm && run !== null && played.current !== run) {
      const { points, times, seconds } = sweep(lines, target ?? null, it.offsetWidth - PAD);
      const [x, y] = [points.map((p) => p[0]), points.map((p) => p[1])];
      setLooking(true);
      void animate(shade.current!, { opacity: [0, 1], x: x[0], y: y[0] }, { duration: 0.24 });
      await animate(it, { opacity: [0, 1], x: x[0], y: y[0], z: [ABOVE * 3, ABOVE], rotateX: 0, rotateZ: 0 }, { duration: 0.24, ease: "easeOut" });
      if (stopped()) return;
      await animate(both, { x, y }, { duration: seconds, times, ease: "linear" });
      if (stopped()) return;
    }
    played.current = run;
    setLooking(false);
    if (target) {
      void animate(shade.current!, { opacity: 0, x: target.left, y: target.top }, quick);
      void animate(it, { opacity: 1, x: target.left, y: target.top, rotateX: 0, rotateZ: 0 }, quick);
      void animate(it, { z: 5 }, calm ? quick : { type: "spring", stiffness: 520, damping: 24 });
      return;
    }
    // Off the front edge, and to rest against it.
    const floor = it.parentElement!.offsetHeight;
    void animate(shade.current!, { opacity: 0 }, quick);
    void animate(it, { opacity: 1, x: lines[0].left, y: floor + 16, z: 46, rotateX: calm ? 0 : [null, -96, -18], rotateZ: calm ? 0 : [null, 7, -2.5] }, { duration: calm ? 0 : 0.75, times: [0, 0.45, 1], ease: "easeInOut" });
  });
  useEffect(() => {
    let over = false;
    const frame = requestAnimationFrame(() => void move(() => over));
    return () => {
      over = true;
      cancelAnimationFrame(frame);
    };
  }, [seen, run, reading, glyphs, calm]);

  const tone = { "--tone": looking || !reading ? "var(--primary)" : TONE[reading.verdict] } as CSSProperties;
  const spans: RulerSpan[] = span && reading && !looking ? [{ from: span[0] + 1, to: span[1], tone: TICKS[reading.verdict] }] : [];
  return (
    <div ref={box} data-desk={looking ? "looking" : "still"} className="relative pb-22 perspective-[1500px] lg:pb-24">
      <div aria-hidden className="absolute inset-x-[4%] bottom-4 h-24 rounded-[50%] bg-primary/12 blur-2xl" />
      <motion.div style={calm === false ? { rotateX: lean, rotateY: turn } : undefined} className="glass-slab relative transform-3d">
        <div className="px-5 pt-5 pb-6 lg:px-9 lg:pt-7 lg:pb-9">
          <div className="grid">
            {messages.map((m) => {
              const here = m.text === text;
              return (
                <div key={m.id} className={cn("col-start-1 row-start-1 transition-opacity duration-300", !here && "invisible opacity-0")}>
                  <p className="mb-3 text-body">{m.title}</p>
                  <p className={cn(WORDS, "text-foreground")}>{here && reading && !looking ? mark(m.text, reading) : m.text}</p>
                </div>
              );
            })}
          </div>
          <Ruler text={text} className="mt-7 h-8" window={reading?.verdict === "negated" && !looking ? reading.window : null} spans={spans} />
        </div>

        <div ref={shade} aria-hidden className="absolute top-0 left-0 h-10 rounded-sm bg-[rgb(var(--shade)/0.6)] opacity-0 blur-md" style={{ width: first ? first.right - first.left : 160 }} />
        {!looking && boxes.slice(1).map((b) => (
          <span
            key={`${b.from}-${b.top}`}
            aria-hidden
            style={{ ...tone, left: b.left - PAD, top: b.top, width: b.right - b.left + 2 * PAD, height: b.bottom - b.top }}
            className="claim-plate absolute animate-in duration-300 fade-in-0"
          />
        ))}
        <div
          ref={plate}
          aria-hidden
          data-plate={reading?.verdict}
          // Its own words must not be mixed up with the ones it passes over.
          style={{ ...tone, ...((looking || !first) && { "--under": "var(--card)" }), ...(first ? { width: first.right - first.left + 2 * PAD, height: first.bottom - first.top } : { maxWidth: "88%", height: "2.75rem" }) }}
          className="claim-plate absolute top-0 left-0 opacity-0"
        >
          {/* Once it lies on the words, the words are read through it. */}
          <span
            style={{ paddingInline: PAD }}
            className={cn("flex h-full items-center overflow-clip whitespace-nowrap text-foreground transition-opacity duration-200", first ? cn(WORDS, "leading-none lg:leading-none") : "px-3 text-xl", first && !looking && "opacity-0")}
          >
            {first ? text.slice(first.from, first.to) : claim}
          </span>
        </div>
      </motion.div>

      <div aria-hidden className="invisible absolute inset-x-0 top-0 px-5 pt-5 lg:px-9 lg:pt-7">
        <p className="mb-3 text-body">.</p>
        <p ref={copy} className={WORDS}>{text}</p>
      </div>
    </div>
  );
}
