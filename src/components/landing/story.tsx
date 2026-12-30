"use client";

import { motion as move, useInView, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { useCalm, useGraphics, useMedia } from "@/lib/client/media";
import { useTurn } from "@/lib/client/turns";
import { TO_BE_CONFIRMED } from "@/lib/dimensions";
import type { Beat } from "@/lib/landing/answer-story";
import { heroPhrases, railOf, readClaim, type StoryRow } from "@/lib/landing/story";
import { trialAt } from "@/lib/landing/trial";
import type { Motion, StageStatus } from "@/lib/three/stage";
import { cn } from "@/lib/utils";
import { ClientFills, OFFER, STAY } from "./client-fills";
import { QuotedMessage } from "./quoted-message";
import { SplitDiff, type Tried } from "./split-diff";
import { placeName, Steer, type Subject } from "./steer";
import { Still } from "./still";
import type { StoryControls } from "./story-canvas";

const StoryCanvas = dynamic(() => import("./story-canvas").then((m) => m.StoryCanvas), { ssr: false });

/** The same as the `pinned` variant in globals.css. */
const PINNED = "(width >= 64rem) and (height >= 36rem) and (prefers-reduced-motion: no-preference)";

/**
 * The top of the page: the client's message goes into a brief of seven glass bars, the guesses of a general AI break on
 * them, and the client's answers fill the ones that are still open. On a wide screen all of it is one scene that stays
 * in the window while the page scrolls over it. On a small one the opening has the scene in a place of its own, the
 * guesses are a table and the answers are a list.
 */
export function Story({ message, rows, invented, beats, children }: {
  message: string;
  rows: StoryRow[];
  invented: string[];
  beats: Beat[];
  /** The headline and the ways in. */
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLElement>(null);
  const guessing = useRef<HTMLElement>(null);
  const fills = useRef<HTMLElement>(null);
  const calm = useCalm();
  const able = useGraphics();
  const wide = useMedia(PINNED);
  const place = useRef<HTMLDivElement>(null);
  /** On a phone the scene lies under the first screen. It is built when the reader gets there, and plays from the start. */
  const reached = useInView(place, { once: true, margin: "0px 0px -14% 0px" });
  const turn = useTurn("gate", useInView(track, { initial: true, margin: "50% 0px" }));
  const [status, setStatus] = useState<StageStatus>("loading");
  const [motion, setMotion] = useState<Motion>("playing");
  const [subject, setSubject] = useState<Subject | null>(null);
  const [at, setAt] = useState(0);
  const [offered, setOffered] = useState(false);
  const [trial, setTrial] = useState<Tried>({ index: 0, refused: false });
  const controls = useRef<StoryControls | null>(null);
  const slider = useRef<HTMLInputElement>(null);
  const phrases = useMemo(() => heroPhrases(rows, invented), [rows, invented]);
  const guesses = useMemo(() => rows.map((row) => row.invented ?? ""), [rows]);
  const shown = calm ? "static" : able === false ? "unavailable" : status;
  const live = shown === "ready";

  const { scrollYProgress: gone } = useScroll({ target: opening, offset: ["start start", "end start"] });
  const { scrollYProgress: tried } = useScroll({ target: guessing, offset: ["start start", "end end"] });
  const { scrollYProgress: seen } = useScroll({ target: fills, offset: ["start start", "end end"] });
  /** The strip would pass in front of the glass on its way out. */
  const strip = useTransform(gone, [0.04, 0.22], [1, 0]);
  /** Once it cannot be seen, a click there is meant for the glass. */
  const reach = useTransform(strip, (seen) => (seen > 0.2 ? "auto" : "none"));
  /** It can still be reached by keyboard after it has faded. Then the page goes back to where it can be seen. */
  const backToStrip = (e: SyntheticEvent) => {
    if (wide && strip.get() < 0.5 && (e.target as Element).matches(":focus-visible")) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const last = beats.length - 1;
  useMotionValueEvent(tried, "change", (progress) => {
    const { index, refused } = trialAt(progress, rows.length);
    setTrial((now) => (now.index === index && now.refused === refused ? now : { index, refused }));
  });
  useMotionValueEvent(seen, "change", (progress) => {
    if (!wide) return;
    setAt(Math.min(last, Math.floor(progress * (last + STAY))));
    setOffered(progress > OFFER);
  });

  const takeControls = useCallback((next: StoryControls | null) => {
    controls.current = next;
    // A scene that is built again starts from the message, with nothing chosen in it.
    if (!next) setSubject(null);
  }, []);
  /** How far the scene is. The slider is moved by hand, because sixty renders a second would be wasted on it. */
  const reachedAt = useRef(0);
  const showPlace = useCallback(() => {
    const input = slider.current;
    if (!input || input.matches(":active")) return;
    const place = reachedAt.current;
    input.value = String(place);
    input.style.setProperty("--at", String(place));
    if (input.getAttribute("aria-valuetext") !== placeName(place)) input.setAttribute("aria-valuetext", placeName(place));
  }, []);
  /** The words of the message light up as their copies leave for the glass. */
  const follow = useCallback((place: number, leaves: number[]) => {
    phrases.forEach(({ from }, i) => {
      if (from) opening.current?.querySelector(`[data-from="${from}"]`)?.toggleAttribute("data-waiting", place < leaves[i]);
    });
    reachedAt.current = place;
    showPlace();
  }, [phrases, showPlace]);
  // The slider comes with the scene, which may have been moved on before that.
  useEffect(() => {
    if (live) showPlace();
  }, [live, showPlace]);
  const choose = useCallback((phrase: number) => {
    setSubject({ phrase });
    controls.current?.focus(phrase);
  }, []);
  const throwClaim = (sent: string) => {
    const reading = readClaim(message, sent);
    setSubject({ thrown: sent });
    controls.current?.focus(null);
    controls.current?.throwClaim(sent, reading.verdict, railOf(rows, reading, sent));
  };

  const canvas = calm === false && able && turn && (wide || (wide === false && reached)) && (
    <div className={cn("absolute inset-0 transition-opacity duration-500", !live && "opacity-0")}>
      <StoryCanvas
        phrases={phrases}
        beats={beats}
        beat={beats[wide ? at : 0]}
        guesses={guesses}
        gone={gone}
        tried={tried}
        seen={seen}
        wide={wide}
        opening={opening}
        onStatus={setStatus}
        onMotion={setMotion}
        onProgress={follow}
        onPick={choose}
        onControls={takeControls}
      />
    </div>
  );

  return (
    <div ref={track} className="relative">
      {/* Starts under the navigation, so it is as high as the window from the first pixel on. */}
      {wide && <div className="absolute inset-x-0 -top-15 bottom-0"><div className="sticky top-0 h-svh overflow-clip">{canvas}</div></div>}

      <section
        ref={opening}
        aria-labelledby="hero-title"
        data-webgl={shown}
        className="relative flex min-h-[calc(100svh-3.75rem)] flex-col pinned:pointer-events-none"
      >
        <div className="page-grid flex-1 items-center gap-y-6 pt-[clamp(0.75rem,3svh,2.5rem)] pb-4">
          <div data-words className="col-span-12 pinned:pointer-events-auto lg:col-span-5">
            {children}
            <figure data-guide="message" className="hero-rise mt-7 max-w-[34rem] [animation-delay:320ms] short:mt-5">
              <figcaption className="mb-2 text-[0.8125rem] text-muted-foreground">One WhatsApp message from a client</figcaption>
              <blockquote className="rounded-2xl rounded-tl-md border border-sheet-edge bg-sheet px-4 py-3">
                <QuotedMessage
                  text={message}
                  rows={rows}
                  chosen={subject && "phrase" in subject ? phrases[subject.phrase].from : undefined}
                  className="text-xl leading-[1.55] short:text-lg short:leading-[1.5]"
                />
              </blockquote>
            </figure>
          </div>
          <div ref={place} data-guide="scene" className="relative col-span-12 h-[29rem] self-stretch max-lg:-mx-[clamp(1.25rem,4vw,3rem)] lg:col-span-7 lg:h-auto pinned:pointer-events-none">
            {!wide && canvas}
            {(shown === "static" || shown === "unavailable") && <Still of="brief" className="absolute inset-0 size-full" />}
          </div>
        </div>
        <move.div style={wide ? { opacity: strip, pointerEvents: reach } : undefined} onFocus={backToStrip} onInput={backToStrip}>
        <Steer
          status={shown}
          motion={motion}
          slider={slider}
          controls={controls}
          message={message}
          phrases={phrases}
          subject={subject}
          onChoose={choose}
          onThrow={throwClaim}
        />
        </move.div>
        {/* What stands in the glass, for anyone who cannot see it. */}
        <dl className="sr-only">
          {rows.map((row) => (
            <div key={row.id}>
              <dt>{row.label}</dt>
              <dd>{row.confirmed.map((q) => q.text).join(", ") || TO_BE_CONFIRMED}</dd>
            </div>
          ))}
        </dl>
      </section>

      <SplitDiff track={guessing} text={message} rows={rows} tried={trial} film={!calm && able !== false} />
      <ClientFills track={fills} beats={beats} at={at} onMove={setAt} offered={offered} pinned={wide === true} live={live && wide === true} />
    </div>
  );
}
