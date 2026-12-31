import { Mesh, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TO_BE_CONFIRMED } from "../dimensions";
import type { Theme } from "../theme/theme";
import type { GlassPart } from "../workspace/glass";
import { BARS, COLUMN, distanceFor, DESK, Glass, Words } from "./bars";
import { Engraving } from "./engraving";
import { ripple, spread, WAVE } from "./feel";
import { createPalette, repaint } from "./palette";
import { GLASS, type StageScene } from "./stage";

/**
 * The brief being worked on, in the same glass as on the landing page. A bar fills when its part is settled, and an open
 * one stays an outline. While a review is on its way, a light reads along the bars, one after another.
 */

const FOV = 24;
const YAW = -0.2;
/** Seconds between two bars when a whole review arrives at once. */
const APART = 0.13;
/** Seconds the light takes to read one bar. */
const READS = 0.34;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

export interface BriefView {
  parts: GlassPart[];
  /** The part being looked at or asked about. It comes forward. */
  current: string | null;
  /** A review is on its way. */
  reading: boolean;
  /** Nothing is left to ask, so a brief that is whole closes into one block. */
  closed: boolean;
}

export interface BriefScene extends StageScene {
  show: (view: BriefView) => void;
  paint: (theme: Theme) => void;
}

export function createBriefScene({ tall, view: first, fonts, theme }: { tall: boolean; view: BriefView; fonts: { client: string; ui: string }; theme: Theme }): BriefScene {
  const shape = tall ? COLUMN : DESK;
  const { half, gap: GAP } = shape;
  const FLOOR = -((BARS * (half.y * 2 + GAP)) / 2) - 0.02;
  const tones = createPalette(theme);
  const lamps = new Vector2();
  const words = new Words(shape, fonts);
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
  // The bars are small here, and a far edge behind a name would cross it out.
  glass.uniforms.uFar.value = 0.06;

  let view = first;
  /** What each bar shows now, and when it takes over what it should show. */
  const bars = first.parts.map((part) => ({ part, next: part, due: 0, solid: 0, swept: 0, lit: 0, out: 0, gap: 0, struck: 9, tone: new Vector3() }));
  const write = ({ label, line }: GlassPart, i: number) => words.write(i, label, line, TO_BE_CONFIRMED);
  first.parts.forEach(write);
  const sum = glass.uniforms.uSum.value as Vector3;
  const wanted = new Vector3();
  const ray = new Raycaster();
  ray.layers.enable(GLASS);
  let clock = 0;
  let closed = 0;
  let complete = false;
  let gaze = 0;
  let far = 16;
  let size = { width: 1, height: 1, above: 0, below: 0 };

  const paint = (next: Theme) => {
    repaint(tones, next);
    dark.value = next === "dark" ? 1 : 0;
    lamp.value = next === "dark" ? 0.62 : 0.85;
  };
  paint(theme);
  const isSure = ({ state }: GlassPart) => state === "confirmed" || state === "user";

  return {
    scene,
    camera,
    duration: 0,
    paint,
    show(next) {
      const arrives = view.reading && !next.reading;
      next.parts.forEach((part, i) => {
        const bar = bars[i];
        if (bar.next.state === part.state && bar.next.line === part.line) return;
        bar.next = part;
        // A whole review fills the bars from the top down. One decision is shown at once.
        bar.due = Math.max(clock, 0.9) + (arrives || clock === 0 ? i * APART : 0);
      });
      view = next;
    },
    pick(x, y) {
      ray.setFromCamera(new Vector2(x, y), camera);
      const bar = meshes.indexOf(ray.intersectObjects(meshes)[0]?.object as (typeof meshes)[number]);
      return bar < 0 ? null : bar;
    },
    solid(x, y) {
      ray.setFromCamera(new Vector2(x, y), camera);
      return ray.intersectObjects(meshes).length > 0;
    },
    resize(width, height, room) {
      size = { width, height, above: room.above, below: room.below };
      camera.aspect = width / height;
      far = distanceFor(shape, size, { width: width * 0.98, height: height * 0.94 }, YAW, FOV);
    },
    update(_time, pointer, _scroll, step, ratio) {
      clock += step;
      const smooth = (rate: number) => 1 - Math.exp(-step / rate);
      let busy = clock < 1.8 || view.reading;
      const go = (value: number, target: number, rate: number) => {
        const next = value + (target - value) * smooth(rate);
        if (Math.abs(target - next) < 0.0015) return target;
        busy = true;
        return next;
      };
      const whole = view.closed && bars.every((b) => isSure(b.part));
      // The last part is settled: light runs up through the whole stack as it closes.
      if (whole && !complete) bars.forEach((bar, i) => void (bar.struck = -(BARS - 1 - i) * WAVE));
      complete = whole;
      closed = go(closed, whole ? 1 : 0, 0.42);
      const shut = ease(closed);
      const ahead = view.parts.findIndex((p) => p.id === view.current);
      gaze = go(gaze, ahead < 0 || whole ? 0 : ((BARS - 1) / 2 - ahead) * 0.09, 0.45);

      const intro = easeOut(clamp(clock / 1.8));
      const yaw = YAW - 0.35 * (1 - intro) + shut * 0.2 + pointer.x * 0.1 + pointer.turn;
      const pitch = mix(0.03, tall ? 0.15 : 0.09, intro) + shut * 0.1 - pointer.y * 0.05;
      camera.position.set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far + gaze * 0.5 - shut * 0.3, Math.cos(yaw) * Math.cos(pitch) * far);
      camera.lookAt(0, gaze - 0.14 - shut * 0.55, 0);
      const { width, height, above, below } = size;
      camera.setViewOffset(width, height, 0, -above, width, height + above + below);
      camera.updateMatrixWorld();
      const pixel = (((Math.tan((FOV * Math.PI) / 360) * 2) / height) * far) / ratio;
      glass.uniforms.uPixel.value = pixel;
      glass.uniforms.uWordsLod.value = Math.max(0, Math.log2(words.perUnit * pixel) - 0.2);

      /** Which bar the light is reading, counted from the top. It starts again after a short rest. */
      const reads = view.reading ? ((clock - 0.7) / READS) % (BARS + 1.5) : -1;
      let light = 0;
      let total = 0;
      sum.set(0, 0, 0);
      bars.forEach((bar, i) => {
        if (bar.next !== bar.part) {
          busy = true;
          if (clock >= bar.due) {
            if (bar.next.line !== bar.part.line) {
              write(bar.next, i);
              bar.swept = 0;
            }
            if (bar.next.state !== bar.part.state && bar.next.state) bar.struck = 0;
            bar.part = bar.next;
          }
        }
        const { state, line, id } = bar.part;
        const sure = isSure(bar.part);
        const here = view.current === id && !whole;
        bar.solid = go(bar.solid, sure ? 1 : 0, 0.22);
        bar.swept = go(bar.swept, line ? 1 : 0, 0.32);
        bar.out = go(bar.out, here ? 1 : 0, 0.18);
        bar.lit = go(bar.lit, here ? 1 : 0, 0.22);
        bar.gap = go(bar.gap, state && !line ? 1 : 0, 0.25);
        const { middle, tone, state: shown, mark, struck } = glass.bars[i];
        bar.tone.copy(state === "confirmed" ? tones.confirmed : state === "unclear" ? tones.unclear : state === "missing" ? tones.gap : tones.sky);
        if (shown.w === 0) tone.copy(bar.tone);
        wanted.copy(bar.tone).sub(tone);
        if (wanted.lengthSq() > 0.0001) {
          tone.addScaledVector(wanted, smooth(0.18));
          busy = true;
        } else tone.copy(bar.tone);

        const along = reads - i;
        if (along > 0 && along < 1) {
          mark.set(mix(-half.x, half.x, along), 0.02, 0.85 * Math.sin(along * Math.PI), 0);
          struck.copy(tones.sky);
        } else if (bar.struck < 1.4) {
          // Light runs out from where the words went in.
          bar.struck += step;
          mark.set(words.start.x, bar.struck, bar.struck < 0 ? 0 : Math.exp(-bar.struck * 2.6) * 0.8 * clamp((1.4 - bar.struck) * 4), 0);
          struck.copy(tone);
          busy = true;
        } else mark.z = 0;
        mark.w = bar.gap;

        // The bars rise from the floor one after another, the lowest first.
        const later = (BARS - 1 - i) * 0.07;
        const risen = easeOut(clamp((clock - later) / 0.7));
        const rest = ((BARS - 1) / 2 - i) * (half.y * 2 + mix(GAP, 0.012, shut)) - shut * (GAP * BARS * 0.5 - 0.06);
        const give = bars.reduce((sum, { struck: since }, j) => sum + ripple(since, Math.abs(i - j)), 0);
        middle.set(pointer.lean * (BARS - 1 - i) * 0.05, mix(FLOOR + half.y + 0.02, rest, risen) + give * (1 - shut * 0.8) + spread(pointer.sway, i) * (1 - shut * 0.8), bar.out * 0.6 * (1 - shut) - pointer.sway * (BARS - 1 - i) * 0.09);
        const flare = risen * (1 - easeOut(clamp((clock - 0.4 - later) / 1.2)));
        const read = along > -0.4 && along < 1.6 ? 0.8 : 0;
        shown.set(bar.solid, bar.swept, Math.max(bar.lit, flare, read), clamp(risen * 1.4));
        meshes[i].position.copy(middle);
        meshes[i].visible = risen > 0.01;
        engraved[i].position.copy(middle);
        engraved[i].visible = meshes[i].visible;
        engraved[i].material.uniforms.uSure.value = bar.part.sure ? 1 : 0;
        // The nearest is drawn first, so what it hides costs nothing.
        meshes[i].renderOrder = -Math.round(bar.out * 10) / 10;
        light += (bar.solid * (0.4 + bar.swept * 0.6)) / BARS;
        total += bar.solid;
        sum.addScaledVector(tone, bar.solid);
      });
      if (total > 0.01) sum.divideScalar(total);
      glass.uniforms.uShine.value = 0.1 + light * 0.78;
      lamps.set(pointer.x * 0.8 - 2.6 * (1 - easeOut(clamp(clock / 2.4))), pointer.y);
      glass.uniforms.uDrift.value = clock * 0.5 + pointer.x * 0.35;
      return busy;
    },
  };
}
