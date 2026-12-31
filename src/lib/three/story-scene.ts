import { Mesh, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, Scene, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TO_BE_CONFIRMED } from "../dimensions";
import type { Beat } from "../landing/answer-story";
import type { HeroPhrase } from "../landing/story";
import { flightOf, trialAt } from "../landing/trial";
import type { Verdict } from "../redteam/attacks";
import type { Theme } from "../theme/theme";
import { BARS, distanceFor, Glass, TALL, WIDE, Words } from "./bars";
import { DROP, Label, PAD } from "./label";
import { Engraving, LOW, PAST, SEEMS, SOFT } from "./engraving";
import { ripple, spread, WAVE } from "./feel";
import { claimPlace, openRow } from "./row";
import { createPalette, repaint } from "./palette";
import { Plate } from "./plate";
import { GLASS, type StageScene } from "./stage";
import { inTwo } from "./words";

/**
 * The brief as seven bars of glass, and the client's message on its way into them. Every quoted phrase leaves its place
 * in the text of the page and flies to its bar. A clear one goes in: light runs through the bar and the words stand
 * engraved in it. A vague one is stopped at the glass and hangs there. A guess the client never wrote smashes on it.
 * That part is a timeline that can be scrubbed. Then the page scrolls on. First a guess flies at every bar, and all of
 * them break. Then the client's answers fill the bars that are still open, until all seven close into one block.
 * `show` and `turn` set where those two parts stand.
 */

const FOV = 24;
/** The navigation covers this many pixels at the top of a stage that fills the window. */
const NAV = 60;

/** The bars rise, then the first phrase leaves. */
const OPENING = 1.5;
const STEP = 0.8;
const FLIGHT = 1.35;
/** A guess comes straight at the glass, and is struck out before it breaks. */
const THROWN = 0.62;
const BREAK_AFTER = 0.62;
const BREAK = 1.2;
const SETTLE = 0.9;
/** How far in front of the glass a vague phrase hangs. */
const HANG = 0.42;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** A phrase of the message on the page: the middle of its left end, and the size of its letters, in pixels of the stage. */
export interface Place {
  x: number;
  y: number;
  size: number;
}

export interface Framing {
  /** The stage fills the window and stays while the page scrolls, with words to the left of the glass. */
  wide: boolean;
  /** Where the glass may stand while the opening is on screen, in pixels from the left and from the bottom. */
  left: number;
  bottom: number;
  /** Where the words beside the guesses end, in pixels from the left. */
  aside: number;
}

/** How much nearer the camera goes at most while the guesses are tried. A window that is not much wider than high has no room for it. */
const CLOSER = 0.16;
/** How far it has walked around the glass by then. */
const TRIED_YAW = 0.44;
/** The air between the glass and the words on its left, and the edge of the window on its right, in pixels. */
const AIR = { left: 36, right: 20 };
/** How far each part of the page has been scrolled, 0 to 1: the opening, the guesses and the answers. */
export interface Scrolled {
  gone: number;
  tried: number;
  seen: number;
}

interface Traveller extends HeroPhrase {
  label: Label | Plate;
  start: number;
  /** When it reaches the glass. */
  lands: number;
  /** Its place along the bar, how much higher than the middle of the line it hangs, and how much it shrinks on the way. */
  x: number;
  up: number;
  fit: number;
  /** Its bar takes in these very words, so they are left standing where the engraved ones appear. */
  engraved: boolean;
}

export interface StoryScene extends StageScene {
  /** When each phrase leaves its place in the message, as a part of the timeline from 0 to 1. */
  leaves: number[];
  show: (beat: Beat) => void;
  turn: (scrolled: Scrolled) => void;
  paint: (theme: Theme) => void;
  /** Sends a claim at one of the bars. The verdict comes from the real gate: the scene only acts it out. */
  throwClaim: (text: string, verdict: Verdict, bar: number) => void;
  /** Singles out one phrase, by its place in the list. */
  focus: (phrase: number | null) => void;
}

interface Options {
  phrases: HeroPhrase[];
  beats: Beat[];
  /** What a general AI would add to each part of the brief, one for each bar. */
  guesses: string[];
  fonts: { client: string; ui: string };
  theme: Theme;
  place: (phrase: number) => Place | null;
  framing: () => Framing;
}

export function createStoryScene({ phrases, beats, guesses, fonts, theme, place, framing }: Options): StoryScene {
  let frame = framing();
  const shape = frame.wide ? WIDE : TALL;
  const { half, gap: GAP } = shape;
  const FLOOR = -((BARS * (half.y * 2 + GAP)) / 2) - 0.02;
  const tones = createPalette(theme);
  const lamps = new Vector2();
  const words = new Words(shape, fonts, 0.6);
  const dark = { value: 1 };
  const lamp = { value: 0.5 };
  const glass = new Glass(tones, shape, words, lamps, dark, lamp);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const box = new RoundedBoxGeometry(half.x * 2, half.y * 2, half.z * 2, 3, 0.05);
  const meshes = glass.bars.map(() => new Mesh(box, glass));
  const engraved = glass.bars.map((bar, i) => new Engraving(bar, i, shape, words, tones));
  // Drawn last, so no light is worked out for the part of the floor that the bars cover.
  const floor = new Mesh(new PlaneGeometry(18, 13).rotateX(-Math.PI / 2), glass);
  floor.position.y = FLOOR;
  floor.renderOrder = 2;
  for (const mesh of [...meshes, floor]) mesh.layers.set(GLASS);
  scene.add(...meshes, floor, ...engraved);
  glass.uniforms.uFloor.value = FLOOR;

  /** The client's own words. */
  const quote = (text: string, tone: "confirmed" | "unclear", size: number) => {
    const label = new Label(text, { font: fonts.client, size, dashed: tone === "unclear" }, { ink: tones.ink, tone: tones[tone], sky: tones.sky });
    scene.add(label);
    return label;
  };
  /** Words that are not the client's. */
  const guess = (rows: string[], size: number) => {
    const plate = new Plate(rows, { font: fonts.ui, size }, tones, lamps, dark);
    scene.add(plate);
    return plate;
  };

  const start = words.start;
  const travellers: Traveller[] = [];
  {
    let at = OPENING;
    const taken = Array.from({ length: BARS }, () => start.x);
    // Within a bar the clear words come first, because they end up engraved at its start.
    const clear = new Set(phrases.filter((p) => p.kind === "confirmed").map((p) => p.rail));
    for (const phrase of phrases) {
      const made = phrase.kind === "invented";
      const label = phrase.kind === "invented" ? guess([phrase.text], start.size * 0.68) : quote(phrase.text, phrase.kind, start.size);
      const lands = at + (made ? THROWN : FLIGHT);
      travellers.push({ ...phrase, label, start: at, lands, x: start.x, up: 0, fit: 1, engraved: false });
      at += made ? STEP * 1.35 : STEP;
    }
    for (let rail = 0; rail < BARS; rail++) {
      const open = travellers.filter((t) => t.rail === rail && t.kind === "unclear");
      if (clear.has(rail)) continue;
      const row = openRow(open.map((t) => t.label.width), { from: start.x, to: half.x - 0.46, gap: 0.12 });
      open.forEach((t, i) => Object.assign(t, { x: row.at[i], fit: row.fit }));
    }
    for (const kind of ["confirmed", "unclear"] as const) {
      for (const t of travellers) {
        if (t.kind !== kind || !clear.has(t.rail)) continue;
        if (kind === "unclear" && clear.has(t.rail) && taken[t.rail] === start.x) taken[t.rail] += 1;
        t.x = taken[t.rail];
        taken[t.rail] += t.label.width + 0.12;
      }
    }
    for (const t of travellers) {
      if (t.kind === "invented") {
        t.x = half.x - 0.22 - t.label.width;
        continue;
      }
      if (!clear.has(t.rail)) continue;
      // It hangs in front of the glass, so it has to end a little earlier to stand over it.
      const over = t.x + t.label.width - (half.x - 0.44);
      if (over <= 0) continue;
      // Beside engraved words there is some room to give before letters have to shrink.
      if (t.kind === "unclear") t.x -= Math.min(0.28, over);
      t.fit = Math.max(0.5, Math.min(1, (half.x - 0.44 - t.x) / t.label.width));
    }
    for (const t of travellers) {
      const line = beats[0].parts[t.rail].line;
      const spot = t.kind === "confirmed" && line ? words.placeOf(line, t.text) : null;
      if (!spot) continue;
      t.x = spot.x - PAD * spot.size;
      t.up = (DROP - LOW) * spot.size;
      t.fit = spot.size / start.size;
      t.engraved = true;
    }
  }
  /** One guess for each bar, for the part of the page where they are all tried. A small stage has no such part. */
  const trials = frame.wide ? guesses.map((text) => {
    const plate = guess(inTwo(text, (part) => part.length), 0.27);
    const { x, fit } = claimPlace(plate.width, { from: start.x + 0.1, to: half.x - 0.12, name: start.x - 0.05 });
    plate.scale.setScalar(fit);
    return { plate, x, width: plate.width * fit };
  }) : [];
  const landed = Math.max(OPENING, ...travellers.map((t) => t.lands + (t.kind === "invented" ? BREAK_AFTER + BREAK * 0.6 : 0.2)));
  const end = landed + SETTLE;
  const first = beats[0];
  /** When each bar takes in its own words from the message, if it does. */
  const fills = first.parts.map((_, i) => Math.min(...travellers.filter((t) => t.rail === i && t.kind === "confirmed").map((t) => t.lands)));
  const stopped = first.parts.map((_, i) => Math.min(...travellers.filter((t) => t.rail === i && t.kind === "unclear").map((t) => t.lands)));

  /** Where each bar is, and where it is going. */
  const bars = glass.bars.map(() => ({ solid: 0, swept: 0, lit: 0, out: 0, gap: 0, shake: 9, tone: new Vector3(), line: null as string | null, struck: 9, force: 0 }));
  let beat = first;
  let closed = 0;
  let complete = false;
  let gone = 0;
  let tried = 0;
  let seen = 0;
  let scrolled: Scrolled = { gone: 0, tried: 0, seen: 0 };
  /** The height the view leans towards: that of the part being answered. */
  let gaze = 0;
  let near = { opening: 16, answers: 16, guesses: 0 };
  let size = { width: 1, height: 1, above: 0, below: 0 };
  let focused: number | null = null;
  const chosen = travellers.map(() => 0);
  let drift = 0;
  let thrown: { label: Label | Plate; verdict: Verdict; bar: number; clock: number; hit: boolean; x: number } | null = null;
  const wanted = new Vector3();
  const sum = glass.uniforms.uSum.value as Vector3;
  const from = new Vector3();
  const to = new Vector3();
  const bend = new Vector3();
  const spot = new Vector3();
  const forward = new Vector3();
  const flat = new Quaternion();
  const ray = new Raycaster();
  ray.layers.enable(GLASS);

  const write = (i: number, line: string | null) => {
    const { label } = first.parts[i];
    words.write(i, label, line, TO_BE_CONFIRMED);
    bars[i].line = line;
  };
  first.parts.forEach((part, i) => write(i, part.line));

  const paint = (next: Theme) => {
    repaint(tones, next);
    dark.value = next === "dark" ? 1 : 0;
    lamp.value = next === "dark" ? 0.62 : 0.85;
  };
  paint(theme);

  const strike = (bar: number, x: number, tone: Vector3, force: number, wait = 0) => {
    const mark = bars[bar];
    mark.struck = -wait;
    mark.force = force;
    glass.bars[bar].mark.x = x;
    glass.bars[bar].struck.copy(tone);
  };
  /** Which bars a scrub or the running clock has just let something hit, so each impact is acted out once. */
  let clock = 0;

  const YAW = frame.wide ? -0.5 : -0.34;

  return {
    scene,
    camera,
    duration: end,
    leaves: travellers.map((t) => t.start / end),
    paint,
    show(next) {
      next.parts.forEach(({ line }, i) => {
        if (line !== bars[i].line) {
          write(i, line);
          bars[i].swept = 0;
        }
        if (next.part === next.parts[i].id && next.nudge) bars[i].shake = 0;
      });
      beat = next;
    },
    turn: (next) => void (scrolled = next),
    focus: (phrase) => void (focused = phrase),
    pick(x, y) {
      ray.setFromCamera(new Vector2(x, y), camera);
      const over = ray.intersectObjects(travellers.filter((t) => t.kind === "unclear" && t.label.visible).map((t) => t.label))[0];
      if (over) return travellers.findIndex((t) => t.label === over.object);
      const bar = meshes.indexOf(ray.intersectObjects(meshes)[0]?.object as (typeof meshes)[number]);
      const inside = travellers.findIndex((t) => t.rail === bar && t.kind === "confirmed");
      return inside >= 0 ? inside : bar >= 0 && travellers.some((t) => t.rail === bar && t.kind === "unclear") ? travellers.findIndex((t) => t.rail === bar && t.kind === "unclear") : null;
    },
    solid(x, y) {
      ray.setFromCamera(new Vector2(x, y), camera);
      return ray.intersectObjects(meshes).length > 0;
    },
    throwClaim(text, verdict, bar) {
      if (thrown) {
        scene.remove(thrown.label);
        thrown.label.release();
      }
      const label = verdict === "passed" ? quote(text, "confirmed", start.size) : verdict === "vague" ? quote(text, "unclear", start.size) : guess([text], start.size * 0.8);
      label.scale.setScalar(Math.min(1, (half.x - start.x - 0.2) / label.width));
      thrown = { label, verdict, bar, clock: 0, hit: false, x: verdict === "vague" ? start.x : half.x - 0.22 - label.width * label.scale.x };
    },
    resize(width, height, room) {
      frame = framing();
      size = { width, height, above: room.above, below: room.below };
      camera.aspect = width / height;
      const fit = (across: number, up: number, yaw: number) => distanceFor(shape, size, { width: across, height: up }, yaw, FOV);
      near = {
        opening: frame.wide ? fit((width - frame.left) * 0.93, (height - NAV - frame.bottom) * 0.95, YAW) : fit(width * 0.98, height * 0.98, YAW),
        answers: fit(width * 0.56, (height - NAV) * 0.9, 0.2),
        // Only the width counts here: the bars above and below the guess may leave the window.
        guesses: frame.wide ? fit(width - frame.aside - AIR.left - AIR.right, height * 4, TRIED_YAW) : 0,
      };
    },
    update(time, pointer, _scroll, step, ratio) {
      const now = Math.min(time, end);
      const smooth = (rate: number) => 1 - Math.exp(-step / rate);
      let busy = false;
      const go = (value: number, target: number, rate: number) => {
        const next = value + (target - value) * smooth(rate);
        if (Math.abs(target - next) < 0.0015) return target;
        busy = true;
        return next;
      };
      const answering = beat !== first;
      const opening = !answering;
      const settled = answering ? 1 : clamp((now - landed) / SETTLE);
      const whole = beat.settled === beat.parts.length;
      if (whole && !complete) bars.forEach((_, i) => strike(i, -half.x, tones.confirmed, 0.9, (BARS - 1 - i) * WAVE));
      complete = whole;
      closed = go(closed, whole ? 1 : 0, 0.42);
      gone = go(gone, scrolled.gone, 0.12);
      tried = go(tried, scrolled.tried, 0.1);
      seen = go(seen, scrolled.seen, 0.16);
      const trial = trialAt(tried, trials.length).at;
      /** 1 while the guesses are being tried, and 0 before and after. */
      const over = ease(clamp((tried - 0.9) * 10));
      const trying = ease(clamp(tried * 6)) * (1 - over);
      /** 1 as long as their words stand to the left of the glass, which is from the end of the opening. */
      const worded = ease(gone) * (1 - over);
      const asked = beat.parts.findIndex((p) => p.id === beat.part);
      gaze = go(gaze, asked < 0 || whole ? 0 : ((BARS - 1) / 2 - asked) * 0.16, 0.5);
      const shut = ease(closed);

      // The camera first, because the phrases start from where they stand on the page.
      const intro = easeInOut(clamp(now / (end * 0.8)));
      // It walks around the glass while the guesses are tried, and comes back for the answers.
      const yaw = mix(mix(mix(YAW - 0.3, YAW, answering ? 1 : intro), TRIED_YAW, ease(tried)), 0.2, ease(clamp(seen * 2.5))) + shut * 0.26 + pointer.x * 0.07 + pointer.turn;
      const pitch = mix(mix(0.1, 0.2, answering ? 1 : intro), 0.3, seen) + shut * 0.1 - pointer.y * 0.04;
      const nearer = mix(near.opening * mix(1.06, 1, intro), near.answers, ease(gone)) * mix(1 - Math.abs(gaze) * 0.05, 1.02, shut) * (1 - trying * CLOSER * clamp((size.width / size.height - 1.42) * 6));
      const away = Math.max(nearer, near.guesses * worded);
      const level_ = gaze + trying * ((BARS - 1) / 2 - Math.min(BARS - 1, Math.max(0, trial))) * 0.3;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * away, Math.sin(pitch) * away + level_ * 0.5 - shut * 0.3, Math.cos(yaw) * Math.cos(pitch) * away);
      camera.lookAt(shut * 0.12, level_ - 0.12 - shut * 0.55, 0);
      const { width, height, above, below } = size;
      const beside = (AIR.right - AIR.left - frame.aside) / 2;
      const across = frame.wide ? mix(mix(-frame.left / 2, -width * 0.19, ease(gone)), beside, worded) : 0;
      const down = frame.wide ? mix((frame.bottom - NAV) / 2, -NAV / 2, ease(gone)) : 0;
      camera.setViewOffset(width, height, across, down - above, width, height + above + below);
      camera.updateMatrixWorld();
      const unit = (Math.tan((FOV * Math.PI) / 360) * 2) / height;
      const pixel = (unit * away) / ratio;
      glass.uniforms.uPixel.value = pixel;
      glass.uniforms.uWordsLod.value = Math.max(0, Math.log2(words.perUnit * pixel) - 0.2);

      let light = 0;
      sum.set(0, 0, 0);
      bars.forEach((bar, i) => {
        const part = beat.parts[i];
        const sure = part.state === "confirmed" || part.state === "user";
        const filled = answering || now >= fills[i];
        const held = opening && now >= stopped[i];
        const pointed = focused !== null && travellers[focused].rail === i;
        const asks = answering && beat.part === part.id && !whole;
        bar.solid = go(bar.solid, sure && filled ? 1 : 0, 0.22);
        bar.swept = go(bar.swept, part.line && filled ? 1 : 0, 0.38);
        bar.out = go(bar.out, asks ? 1 : pointed ? 0.55 : 0, 0.2);
        bar.lit = go(bar.lit, asks || pointed ? 1 : 0, 0.25);
        // A gap is named once every phrase has found its place, and never behind a phrase that hangs there.
        bar.gap = go(bar.gap, part.line ? 0 : Number.isFinite(stopped[i]) ? (answering || gone > 0.5 ? 1 : 0) : settled >= 0.4 ? 1 : 0, 0.3);
        const { middle, tone, state, mark, struck } = glass.bars[i];
        const named = settled >= 0.4 || answering;
        bar.tone.copy(sure && filled ? tones.confirmed : (held && gone < 0.5) || (part.state === "unclear" && (held || named)) ? tones.unclear : part.state === "missing" && named ? tones.gap : tones.sky);
        if (state.w === 0) tone.copy(bar.tone);
        wanted.copy(bar.tone).sub(tone);
        if (wanted.lengthSq() > 0.0001) {
          tone.addScaledVector(wanted, smooth(0.2));
          busy = true;
        } else tone.copy(bar.tone);
        // An answer that is too vague, or a claim that is thrown back: the bar will not take it, and jolts.
        let jolt = 0;
        if (bar.shake < 1) {
          bar.shake += step * 1.3;
          jolt = Math.sin(bar.shake * 26) * Math.exp(-bar.shake * 5) * 0.16;
          busy = true;
        }
        if (bar.struck < 1.6) {
          bar.struck += step;
          mark.y = bar.struck;
          mark.z = bar.struck < 0 ? 0 : bar.force * Math.exp(-bar.struck * 2.4) * clamp((1.6 - bar.struck) * 4);
          busy = true;
        } else mark.z = 0;
        const { since } = flightOf(trial, i);
        if (trials[i] && since > 0 && since < 0.8) {
          // The page's own scroll moves this, so it stops where the reader stops, and runs back with them.
          mark.set(trials[i].x + trials[i].width / 2, since * 2.1, Math.exp(-since * 4) * 1.5 * clamp((0.8 - since) * 6), 0);
          struck.copy(tones.invented);
          jolt += Math.sin(since * 24) * Math.exp(-since * 8) * -0.09;
        }
        mark.w = bar.gap;
        // The bars rise from the floor one after another, the lowest first.
        const risen = easeOut(clamp((now - 0.1 - (BARS - 1 - i) * 0.09) / 0.75));
        const level = (BARS - 1) / 2 - i;
        const rest = level * (half.y * 2 + mix(GAP, 0.012, shut)) - shut * (GAP * BARS * 0.5 - 0.06);
        // A hit goes on into the bars above and below, and a quick turn leaves the upper ones behind.
        let give = 0;
        for (let j = 0; j < BARS; j++) {
          give += ripple(bars[j].struck, Math.abs(i - j)) * bars[j].force;
          if (trials[j]) give += ripple(flightOf(trial, j).since, Math.abs(i - j)) * 1.4;
        }
        middle.set(jolt + pointer.lean * (BARS - 1 - i) * 0.05, mix(FLOOR + half.y + 0.02, rest, risen) + give * (1 - shut * 0.8) + spread(pointer.sway, i) * (1 - shut * 0.8), bar.out * 0.55 * (1 - shut) - pointer.sway * (BARS - 1 - i) * 0.09);
        // Its edges flare as it comes up.
        const flare = risen * (1 - easeOut(clamp((now - 0.5 - (BARS - 1 - i) * 0.09) / 1.4)));
        state.set(bar.solid, bar.swept, Math.max(bar.lit, flare), clamp(risen * 1.4));
        meshes[i].position.copy(middle);
        meshes[i].visible = risen > 0.01;
        engraved[i].position.copy(middle);
        engraved[i].visible = meshes[i].visible;
        engraved[i].material.uniforms.uSlide.value = answering ? 1 : 0;
        // Only settled words are ever written here, so they keep the colour of ink in a bar that is still open.
        engraved[i].material.uniforms.uSure.value = 1;
        // The nearest is drawn first, so what it hides costs nothing.
        meshes[i].renderOrder = -Math.round(bar.out * 10) / 10;
        light += (bar.solid * (0.4 + bar.swept * 0.6)) / BARS;
        sum.addScaledVector(tone, bar.solid);
      });
      const total = bars.reduce((all, b) => all + b.solid, 0);
      if (total > 0.01) sum.divideScalar(total);
      glass.uniforms.uShine.value = 0.1 + light * 0.78;
      lamps.set(pointer.x * 0.8 + tried * 2.6 + seen * 2.4 - 2.6 * (1 - easeOut(clamp(now / 3.2))), pointer.y);
      drift += step * (busy || now < end ? 0.5 : 0);
      glass.uniforms.uDrift.value = drift + pointer.x * 0.35 + (tried + seen) * 6;

      camera.getWorldDirection(forward);
      travellers.forEach((t, i) => {
        const { label, kind, rail, lands } = t;
        chosen[i] = go(chosen[i], focused === i ? 1 : 0, 0.09);
        const { middle } = glass.bars[rail];
        const passedBy = opening && clock < lands && now >= lands && now - clock < 0.3;
        if (passedBy) strike(rail, t.x + label.width * t.fit * 0.5, tones[kind], kind === "invented" ? 1.1 : 0.8);
        if (passedBy && kind === "invented") bars[rail].shake = 0;

        if (label instanceof Plate) {
          const p = clamp((now - t.start) / THROWN);
          const since = now - lands;
          const shown = answering ? 0 : chosen[i] * (since > BREAK_AFTER + BREAK ? 1 : 0);
          if (shown > 0) {
            // Called back by the reader: struck out, in front of the glass that refused it.
            label.set("uBreak", 0);
            label.set("uReject", 1);
            label.set("uOpacity", shown);
            label.rotation.set(0, 0, 0);
            label.position.set(t.x, middle.y + start.y, half.z + 0.32 + bars[rail].out * 0.5);
            return;
          }
          const back = since > 0 ? 0.22 * Math.sin(clamp(since / 0.5) * Math.PI * 0.5) : 0;
          const depth = mix(half.z + 7.5, half.z + 0.05, p * p);
          label.set("uReject", clamp(since / 0.22));
          label.set("uBreak", clamp((since - BREAK_AFTER) / BREAK));
          label.rotation.set(0, 0, since > 0 ? 0.035 * Math.sin(clamp(since / 0.4) * Math.PI) : (1 - p) * -0.12);
          label.position.set(t.x + (1 - p) * 1.6, middle.y + start.y + (1 - p) * 0.9, depth + back);
          label.set("uOpacity", answering ? 0 : p > 0 ? clamp(p * 4) : 0);
          return;
        }

        const p = clamp((now - t.start) / FLIGHT);
        const home = p > 0 && p < 1 ? place(i) : null;
        const hang = kind === "unclear" ? HANG : 0.04;
        to.set(t.x, middle.y + start.y + t.up, middle.z + half.z + hang);
        if (home) {
          // From its place in the text on the page, to its place on the bar.
          const depth = away * 0.62;
          spot.set((home.x / width) * 2 - 1, 1 - ((home.y + above) / (height + above + below)) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
          from.copy(camera.position).addScaledVector(spot, depth / spot.dot(forward));
          const e = easeInOut(p);
          bend.copy(from).add(to).multiplyScalar(0.5).add(spot.set(0, 0.5, 1.5));
          label.position.set(
            mix(mix(from.x, bend.x, e), mix(bend.x, to.x, e), e),
            mix(mix(from.y, bend.y, e), mix(bend.y, to.y, e), e),
            mix(mix(from.z, bend.z, e), mix(bend.z, to.z, e), e),
          );
          label.quaternion.slerpQuaternions(camera.quaternion, flat, ease(p));
          label.scale.setScalar(mix((home.size * unit * depth) / start.size, t.fit, e));
        } else {
          label.quaternion.copy(flat);
          label.scale.setScalar(t.fit);
          label.position.set(to.x, to.y, to.z);
        }
        const since = now - lands;
        label.set("uRim", kind === "unclear" ? chosen[i] : 0);
        if (kind === "confirmed") {
          // It goes into the glass, and the light that runs through the bar leaves it engraved there.
          const inside = clamp(since / 0.4);
          if (since > 0) label.position.z -= inside * (hang + SEEMS);
          // The two never show side by side: the same light writes the one and wipes the other.
          const long = label.width * t.fit;
          if (t.engraved) label.wipe(since > 0 ? (mix(-half.x - PAST, half.x + PAST, bars[rail].swept) - t.x) / long : -9, SOFT / long);
          label.set("uOpacity", answering ? 0 : p === 0 ? 0 : clamp(p * 6) * (1 - (t.engraved ? 0 : ease(inside))));
        } else {
          // Stopped: it bounces once and hangs in front of the bar, until the client is asked about it.
          if (since > 0) label.position.z += 0.3 * Math.exp(-since * 3.2) * Math.sin(Math.min(since * 7, Math.PI * 2));
          // It makes room for a vague claim that is thrown at the same bar.
          const covered = thrown && thrown.bar === rail && thrown.verdict === "vague" ? clamp(thrown.clock * 3) : 0;
          const leaves = answering ? 1 : Math.max(covered, ease(clamp(gone * 1.6 - 0.2)));
          label.set("uHeld", clamp((p - 0.72) / 0.28));
          label.position.z += leaves * 1.4;
          label.set("uOpacity", p === 0 ? 0 : clamp(p * 6) * (1 - leaves));
        }
      });
      clock = now;

      trials.forEach(({ plate, x, width: wide }, i) => {
        const { flown, since } = flightOf(trial, i);
        const { middle } = glass.bars[i];
        const left = 1 - easeOut(flown);
        plate.set("uOpacity", tried > 0 && since < 0.9 ? clamp(flown * 7) : 0);
        plate.set("uReject", clamp(since / 0.1));
        plate.set("uBreak", clamp((since - 0.1) / 0.62));
        plate.rotation.set(left * 0.35, left * -0.95, left * 0.2);
        // It comes straight from the eye, so it shrinks around its own middle. Along any other line a long one leaves the window on the way.
        const arm = wide / 2;
        const turn = plate.rotation.y;
        const z = half.z + 0.12 + (since > 0 ? 0.3 * (1 - Math.exp(-since * 9)) : 0);
        const toEye = (from: number, eye: number) => mix(from, eye, left * 0.5);
        plate.position.set(
          toEye(x + arm, camera.position.x) - left * 1.2 - arm * Math.cos(turn),
          toEye(middle.y, camera.position.y) + left * 0.6,
          toEye(z, camera.position.z) + arm * Math.sin(turn),
        );
      });

      if (!thrown) return busy;
      thrown.clock += step;
      const { label, verdict, bar, x } = thrown;
      const { middle } = glass.bars[bar];
      const passes = verdict === "passed";
      const vague = verdict === "vague";
      const p = clamp(thrown.clock / 0.55);
      const since = thrown.clock - 0.55;
      if (since >= 0 && !thrown.hit) {
        thrown.hit = true;
        strike(bar, x + label.width * label.scale.x * 0.5, passes ? tones.confirmed : vague ? tones.unclear : tones.invented, 1.3);
        if (!passes) bars[bar].shake = 0;
      }
      const depth = mix(half.z + 8, half.z + (vague ? HANG + 0.25 : 0.05), p * p);
      label.rotation.set(0, 0, since > 0 && !passes && !vague ? 0.04 * Math.sin(clamp(since / 0.4) * Math.PI) : (1 - p) * 0.1);
      label.position.set(x - (1 - p) * 1.4, middle.y + start.y + (1 - p) * 0.8, middle.z + depth + (since > 0 && !passes ? 0.22 * Math.sin(clamp(since / 0.5) * Math.PI * 0.5) : 0));
      let there = clamp(p * 5);
      if (passes) {
        label.position.z -= clamp((since - 0.5) / 0.6) * 0.3;
        there *= 1 - ease(clamp((since - 0.7) / 0.7));
        bars[bar].lit = Math.max(bars[bar].lit, since > 0 ? Math.exp(-since * 1.6) : 0);
      } else if (label instanceof Label) label.set("uHeld", p > 0.8 ? 1 : 0);
      else {
        label.set("uReject", clamp(since / 0.22));
        label.set("uBreak", clamp((since - 0.75) / 1.4));
      }
      if (gone > 0.4 || now < end) there = 0;
      label.set("uOpacity", there);
      return busy || since < 2.4;
    },
  };
}
