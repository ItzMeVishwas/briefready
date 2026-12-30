import { Mesh, PerspectiveCamera, PlaneGeometry, Scene, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TO_BE_CONFIRMED } from "../dimensions";
import type { Beat } from "../landing/answer-story";
import type { Theme } from "../theme/theme";
import { BARS, Glass, HALF, Words } from "./bars";
import { createPalette, repaint } from "./palette";
import type { StageScene } from "./stage";

/**
 * The brief as seven bars of glass, each engraved with what the client said about one part of the work. An open part is
 * only an outline. An answer sends light through its bar and the words appear behind it. Once every part is clear, the
 * bars close into one block. Where things stand is set by `show`, and how far the page has scrolled turns the view.
 */

const FOV = 24;
const GAP = 0.2;
/** The navigation covers this many pixels at the top of the stage. */
const NAV = 60;
const FLOOR = -((BARS * (HALF.y * 2 + GAP)) / 2) - 0.02;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

export interface BriefStageScene extends StageScene {
  show: (beat: Beat) => void;
  /** How far the reader is through the scene, 0 to 1. */
  turn: (progress: number) => void;
  paint: (theme: Theme) => void;
}

export function createBriefScene(first: Beat, fonts: { client: string; ui: string }, theme: Theme): BriefStageScene {
  const tones = createPalette(theme);
  const lamps = new Vector2();
  const words = new Words(fonts);
  const dark = { value: 1 };
  const lamp = { value: 0.5 };
  const glass = new Glass(tones, words, lamps, dark, lamp);
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const shape = new RoundedBoxGeometry(HALF.x * 2, HALF.y * 2, HALF.z * 2, 3, 0.05);
  const meshes = glass.bars.map(() => new Mesh(shape, glass));
  const floor = new Mesh(new PlaneGeometry(18, 13).rotateX(-Math.PI / 2), glass);
  floor.position.y = FLOOR;
  floor.renderOrder = -1;
  scene.add(floor, ...meshes);
  glass.uniforms.uFloor.value = FLOOR;

  /** Where each bar is, and where it is going. */
  const bars = glass.bars.map(() => ({ solid: 0, solidTo: 0, swept: 0, sweptTo: 0, lit: 0, out: 0, outTo: 0, shake: 9, tone: new Vector3(), line: "" }));
  let closed = 0;
  let closedTo = 0;
  let progress = 0;
  let seen = 0;
  /** The height the view leans towards: that of the part being answered. */
  let gaze = 0;
  let gazeTo = 0;
  let distance = 16;
  let began = false;
  const wanted = new Vector3();

  const colour = (state: Beat["parts"][number]["state"]) => (state === "unclear" ? tones.unclear : state === "missing" ? tones.gap : tones.confirmed);

  const show = (beat: Beat) => {
    beat.parts.forEach(({ id, label, state, line }, i) => {
      const bar = bars[i];
      const settled = state === "confirmed" || state === "user";
      const text = line ?? "";
      if (text !== bar.line || !began) {
        words.write(i, label, line, TO_BE_CONFIRMED);
        bar.line = text;
        if (began) bar.swept = 0;
      }
      bar.solidTo = settled ? 1 : 0;
      bar.sweptTo = line ? 1 : 0;
      bar.outTo = beat.part === id ? 1 : 0;
      if (beat.part === id && beat.nudge) bar.shake = 0;
      bar.tone.copy(colour(state));
      if (!began) {
        bar.solid = bar.solidTo;
        bar.swept = bar.sweptTo;
        glass.bars[i].tone.copy(bar.tone);
      }
    });
    closedTo = beat.settled === beat.parts.length ? 1 : 0;
    const asked = beat.parts.findIndex((p) => p.id === beat.part);
    gazeTo = asked < 0 || closedTo ? 0 : ((BARS - 1) / 2 - asked) * 0.16;
    if (closedTo) for (const bar of bars) bar.outTo = 0;
    began = true;
  };
  const paint = (next: Theme) => {
    repaint(tones, next);
    dark.value = next === "dark" ? 1 : 0;
    lamp.value = next === "dark" ? 0.5 : 0.8;
    if (began) glass.bars.forEach((bar) => bar.tone.set(-1, -1, -1));
  };
  paint(theme);
  show(first);

  return {
    scene,
    camera,
    duration: 0,
    show,
    paint,
    turn: (to) => void (progress = to),
    resize(width, height, room) {
      camera.aspect = width / height;
      const half = Math.tan((FOV * Math.PI) / 360);
      // The bars take the right-hand part of the stage. The words of the section keep the left.
      const wide = (HALF.x * 2.12) / (half * camera.aspect * 2 * 0.56);
      const tall = (BARS * (HALF.y * 2 + GAP) * 1.12) / (half * 2 * 0.86 * (1 - NAV / height));
      distance = Math.max(wide, tall) + HALF.z;
      camera.setViewOffset(width, height, -width * 0.19, -room.above - NAV / 2, width, height + room.above + room.below);
      const unit = (half * 2 * distance) / height;
      glass.uniforms.uPixel.value = unit / Math.min(window.devicePixelRatio, 2);
      glass.uniforms.uWordsLod.value = Math.max(0, Math.log2(words.perUnit * (unit / Math.min(window.devicePixelRatio, 2))) - 0.2);
    },
    update(_time, pointer, _scroll, step) {
      const near = (rate: number) => 1 - Math.exp(-step / rate);
      let busy = false;
      const go = (from: number, to: number, rate: number) => {
        const next = from + (to - from) * near(rate);
        if (Math.abs(to - next) < 0.0015) return to;
        busy = true;
        return next;
      };
      closed = go(closed, closedTo, 0.42);
      seen = go(seen, progress, 0.16);
      gaze = go(gaze, gazeTo, 0.5);
      const shut = ease(closed);
      let light = 0;
      bars.forEach((bar, i) => {
        bar.solid = go(bar.solid, bar.solidTo, 0.22);
        bar.swept = go(bar.swept, bar.sweptTo, 0.38);
        bar.out = go(bar.out, bar.outTo, 0.2);
        bar.lit = go(bar.lit, bar.outTo, 0.25);
        const { middle, tone, state } = glass.bars[i];
        if (tone.x < 0) tone.copy(bar.tone);
        wanted.copy(bar.tone).sub(tone);
        if (wanted.lengthSq() > 0.0001) {
          tone.addScaledVector(wanted, near(0.2));
          busy = true;
        } else tone.copy(bar.tone);
        // An answer that is too vague: the bar will not take it, and jolts.
        let jolt = 0;
        if (bar.shake < 1) {
          bar.shake += step * 1.3;
          jolt = Math.sin(bar.shake * 26) * Math.exp(-bar.shake * 5) * 0.16;
          busy = true;
        }
        const level = (BARS - 1) / 2 - i;
        middle.set(jolt, level * (HALF.y * 2 + mix(GAP, 0.012, shut)) - shut * (GAP * BARS * 0.5 - 0.06), bar.out * 0.55 * (1 - shut));
        state.set(bar.solid, bar.swept, bar.lit);
        meshes[i].position.copy(middle);
        light += bar.solid / BARS;
      });
      glass.uniforms.uShine.value = 0.1 + light * 0.75;

      const yaw = mix(-0.5, 0.2, ease(clamp(seen))) + shut * 0.26 + pointer.x * 0.07;
      const pitch = mix(0.2, 0.3, seen) + shut * 0.1 - pointer.y * 0.04;
      const away = distance * mix(1 - Math.abs(gaze) * 0.05, 1.02, shut);
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * away, Math.sin(pitch) * away + gaze * 0.5 - shut * 0.3, Math.cos(yaw) * Math.cos(pitch) * away);
      camera.lookAt(shut * 0.12, gaze - 0.12 - shut * 0.55, 0);
      lamps.set(pointer.x * 0.8 + seen * 2.4, pointer.y);
      return busy;
    },
  };
}
