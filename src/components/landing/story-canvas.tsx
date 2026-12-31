"use client";

import type { MotionValue } from "motion/react";
import { useEffect, useRef, type RefObject } from "react";
import { useTheme } from "@/lib/client/theme";
import type { Beat } from "@/lib/landing/answer-story";
import type { HeroPhrase } from "@/lib/landing/story";
import type { Verdict } from "@/lib/redteam/attacks";
import { readTheme } from "@/lib/theme/theme";
import { loadFonts } from "@/lib/three/fonts";
import { mountStage, type Motion, type StageStatus } from "@/lib/three/stage";
import { createStoryScene, type StoryScene } from "@/lib/three/story-scene";

/** What the controls on the page can do to the scene. */
export interface StoryControls {
  toggle: () => void;
  seek: (at: number, glide?: boolean) => void;
  throwClaim: (text: string, verdict: Verdict, bar: number) => void;
  /** Singles out one of the phrases, by its place in `heroPhrases`. */
  focus: (phrase: number | null) => void;
}

interface Props {
  phrases: HeroPhrase[];
  beats: Beat[];
  /** The one the reader has scrolled to. */
  beat: Beat;
  guesses: string[];
  /** How far the opening, the guesses and the answers have been scrolled. */
  gone: MotionValue<number>;
  tried: MotionValue<number>;
  seen: MotionValue<number>;
  /** The canvas fills the window, and the glass stands beside words. */
  wide: boolean;
  /** The opening, which holds the message in `data-words` and its controls in `data-steer`. The glass keeps clear of both. */
  opening?: RefObject<HTMLElement | null>;
  onStatus: (status: StageStatus) => void;
  onMotion?: (motion: Motion) => void;
  onProgress?: (at: number, leaves: number[]) => void;
  onPick?: (phrase: number) => void;
  /** Hands over the controls once the scene is built, and null when it is taken down. */
  onControls?: (controls: StoryControls | null) => void;
}

/** Where one scene stays for the whole story: past this much of the opening the reader is on to the answers, so the message is finished at once. */
const HURRY = 0.3;

export function StoryCanvas({ phrases, beats, beat, guesses, gone, tried, seen, wide, opening, onStatus, onMotion, onProgress, onPick, onControls }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  /** Set while the scene is running, so a new theme or answer changes it instead of building it again. */
  const running = useRef<{ scene: StoryScene; wake: () => void } | null>(null);
  const latest = useRef(beat);

  useEffect(() => {
    latest.current = beat;
    running.current?.scene.show(beat);
    running.current?.wake();
  }, [beat]);
  useEffect(() => {
    running.current?.scene.paint(theme);
    running.current?.wake();
  }, [theme]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let left = false;
    void loadFonts().then((fonts) => {
      const box = host.current;
      const page = opening?.current;
      if (left || !box) return;
      const marks = phrases.map(({ from }) => (from && page ? page.querySelector<HTMLElement>(`[data-from="${from}"]`) : null));
      const place = (phrase: number) => {
        const mark = marks[phrase];
        const line = mark?.getClientRects()[0];
        if (!mark || !line) return null;
        const { left: x, top: y } = box.getBoundingClientRect();
        return { x: line.left - x, y: line.top + line.height / 2 - y, size: parseFloat(getComputedStyle(mark).fontSize) };
      };
      const framing = () => {
        const words = page?.querySelector("[data-words]");
        const steer = page?.querySelector("[data-steer]");
        if (!wide || !page || !words || !steer) return { wide, left: 0, bottom: 0, aside: 0 };
        const strip = page.getBoundingClientRect().bottom - steer.getBoundingClientRect().top;
        const from = box.getBoundingClientRect().left;
        const left = words.getBoundingClientRect().right - from;
        // It has no size as long as it is hidden.
        const beside = document.querySelector("[data-aside]")?.getBoundingClientRect().right;
        return { wide: true, left, bottom: strip, aside: beside ? beside - from : left };
      };
      let scene: StoryScene | undefined;
      const build = () => (scene = createStoryScene({ phrases, beats, guesses, fonts, theme: readTheme(document.documentElement.dataset.theme ?? null), place, framing }));
      const stage = mountStage(box, build, {
        onStatus, onMotion, onPick,
        onProgress: (at) => onProgress?.(at, scene!.leaves),
        // Above a small stage stands the message, and its words have to be seen leaving it.
        room: wide ? { above: 0, below: 0 } : { above: 260, below: 88 },
        // On a small screen the glass is further down, and the reader should see the first phrase leave.
        startAt: wide ? 0 : 0.45,
      });
      dispose = stage.dispose;
      if (!scene) return;
      const { throwClaim, focus, turn, show, leaves } = scene;
      running.current = { scene, wake: stage.wake };
      onProgress?.(0, leaves);
      show(latest.current);
      let started = false;
      let hurried = false;
      const follow = () => {
        const on = wide && gone.get() > HURRY;
        // A small stage scrolls away with the page and shows nothing after the opening, so nothing has to leave it.
        turn({ gone: wide ? gone.get() : 0, tried: tried.get(), seen: seen.get() });
        if (on && !hurried) stage.seek(1, started);
        hurried = on;
        stage.wake();
      };
      follow();
      started = true;
      const stops = [gone, tried, seen].map((value) => value.on("change", follow));
      dispose = () => {
        stops.forEach((stop) => stop());
        stage.dispose();
      };
      onControls?.({
        toggle: stage.toggle,
        seek: stage.seek,
        focus: (phrase) => {
          focus(phrase);
          stage.wake();
        },
        throwClaim: (text, verdict, bar) => {
          // The message has to be in the glass before anything new can hit it.
          stage.seek(1);
          throwClaim(text, verdict, bar);
          stage.wake();
        },
      });
    });
    return () => {
      left = true;
      running.current = null;
      dispose?.();
      onControls?.(null);
      onMotion?.("playing");
      onStatus("loading");
    };
  }, [phrases, beats, guesses, gone, tried, seen, wide, opening, onStatus, onMotion, onProgress, onPick, onControls]);

  return <div ref={host} className="absolute inset-0" />;
}
