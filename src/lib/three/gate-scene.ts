import {
  BufferGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, PerspectiveCamera, Scene,
} from "three";
import { TO_BE_CONFIRMED } from "../dimensions";
import { messagePieces, type StoryRow } from "../landing/story";
import { Label, rgb } from "./label";
import type { Verdict } from "../redteam/attacks";
import { Sheet } from "./sheet";
import { MAX_CONTACTS, Slab } from "./slab";
import type { StageScene } from "./stage";

/**
 * The hero scene. A real message floats in the dark. A sheet of paper slides out of a slab of glass, and
 * confirmed phrases pass through the glass onto it, turning to ink letter by letter. Each lands on one of seven
 * lines, one for each part of a brief. Vague phrases are held in front of the glass: like everywhere else in the
 * product, they never reach the brief. Claims the client never made hit the glass, are struck out, and fall.
 * Parts with nothing confirmed end as "To be confirmed". It plays once, can be scrubbed, and rests on the
 * finished brief. The last line of the sheet is for claims the visitor throws at it.
 */

const RAW = rgb("#CBD5E1");
const INK = rgb("#0B1322");
const SOFT_INK = rgb("#3D4B61");
const MUTED = rgb("#94A3B8");
const SKY = rgb("#38BDF8");
/** Only confirmed is ever seen on paper. The others are seen in the dark, before the glass. */
const TONES = { confirmed: rgb("#07845F"), unclear: rgb("#FBBF24"), invented: rgb("#FB7185") };
const SKY_INK = rgb("#07527C");
const WHITE = rgb("#F1F5F9");
const MISSING_INK = rgb("#8F1036");

const FOV = 26;
/**
 * How much of the scene has to fit, for each shape of stage. A phone has no room beside the rails
 * for their names, so there the rails are further apart and each name sits above its phrases.
 */
const WIDE = { width: 16.4, height: 9.1, yaw: -0.26, railGap: 0.86, shift: 0.08, pan: 0.16, values: 2.75, nameSize: 1, lineHeight: 0.74 };
const NARROW = { width: 11.2, height: 13.8, yaw: -0.13, railGap: 1.42, shift: 0.34, pan: 0.26, values: 0, nameSize: 1.25, lineHeight: 0.62 };
const TEXT_SIZE = 0.46;
const WORD_SPACE = 0.06;
const SLAB_DEPTH = 2.9;
/** Where the front glass covers the plane the text travels in, seen at the angle above. */
const GLASS_REACH = 1.05;
const RAIL_START = 1.2;
/** The seven parts of a brief, and the line for the visitor's own claim. */
const LINES = 8;
/** Space above and below the message for its label, which perspective makes a little larger. */
const LABEL_ROOM = 2;

/** Time to read the message before its first phrase moves. */
const OPENING = 1.3;
/** The view turns towards the sheet as it comes out, before the first phrase lands on it. */
const TURN_FROM = 0.5;
const TURN = 2;
const SHEET_FROM = 1.1;
const SHEET_OUT = 1.5;
const STEP = 0.75;
const TRAVEL = 2.4;
const SETTLE = 0.8;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** A fixed scatter, so every visit looks the same and nothing is random. */
const scatter = (i: number) => {
  const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
};

interface Traveller {
  label: Label;
  kind: keyof typeof TONES;
  rail: number;
  /** Distance from the start of the rail, after any phrase already on it. */
  offset: number;
  /** Where a vague phrase waits in front of the glass. */
  held: { x: number; y: number; scale: number };
  /** A phrase wider than its column starts smaller, so it never begins inside the glass. */
  home: { x: number; y: number; tilt: number; scale: number };
  start: number;
}

/** One claim from the visitor, on its way to the glass. */
interface Thrown {
  label: Label;
  verdict: Verdict;
  clock: number;
}

export interface GateStageScene extends StageScene {
  /** Sends a claim at the glass. The verdict comes from the real gate: the scene only acts it out. */
  throwClaim: (text: string, verdict: Verdict) => void;
}

export function createGateScene(
  message: string,
  rows: StoryRow[],
  invented: string[],
  fonts: { client: string; ui: string },
): GateStageScene {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const world = new Group();
  scene.add(world);

  const add = (label: Label, order: number) => {
    label.renderOrder = order;
    label.set("uGateIn", -GLASS_REACH);
    label.set("uGateOut", 0.04);
    world.add(label);
    return label;
  };

  const slabs = [-0.62, 0, 0.62].map((x, i) => {
    const main = i === 1;
    const slab = new Slab({ width: 0.1, height: main ? 7.5 : 6.8, depth: main ? SLAB_DEPTH : SLAB_DEPTH * 0.84 }, main ? 0.9 : 0.35);
    slab.position.x = x;
    world.add(slab);
    return slab;
  });
  const [, gate] = slabs;

  let view = WIDE;
  let distance = 16;
  const railY = (rail: number) => ((LINES - 1) / 2 - rail) * view.railGap;
  const sheet = new Sheet();
  sheet.renderOrder = 0.5;
  world.add(sheet);
  const rails = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: "#A9B6C8", depthTest: false, transparent: true }));
  rails.renderOrder = 1;
  world.add(rails);

  const names = rows.map((row) => add(new Label(row.label, { font: fonts.ui, weight: 500, size: 0.27 }, SOFT_INK, SOFT_INK, SOFT_INK), 2));
  const yours = add(new Label("Your claim", { font: fonts.ui, weight: 600, size: 0.27 }, SKY_INK, SKY_INK, SKY_INK), 2);
  const gaps = rows.map((row) =>
    row.confirmed.length > 0
      ? null
      : add(new Label(TO_BE_CONFIRMED, { font: fonts.ui, weight: 500, size: 0.32 }, MISSING_INK, MISSING_INK, MISSING_INK), 2),
  );

  const sorted = rows
    .flatMap((row, rail) => [
      ...row.confirmed.map((quote) => ({ ...quote, kind: "confirmed" as const, rail })),
      ...row.unclear.map((quote) => ({ ...quote, kind: "unclear" as const, rail })),
    ])
    .sort((a, b) => a.from - b.from);
  // One made-up claim after every second real phrase, so both outcomes stay in view.
  const queue = sorted.flatMap((entry, i) => {
    const claim = i % 2 === 1 ? invented[(i - 1) / 2] : undefined;
    return claim ? [entry, { text: claim, from: 0, kind: "invented" as const, rail: (i * 3 + 1) % 7 }] : [entry];
  });

  const used = rows.map(() => 0);
  const travellers = queue.map(({ text, kind, rail }, i): Traveller => {
    // The serif belongs to the client. A guess is set in the interface font, so it never looks like a quote.
    const style = kind === "invented" ? { font: fonts.ui, size: 0.38 } : { font: fonts.client, size: TEXT_SIZE };
    const label = add(new Label(text, style, RAW, kind === "invented" ? TONES.invented : INK, TONES[kind]), 10);
    label.set("uUnderline", 1);
    if (kind === "unclear") label.set("uDashes", label.width * 5);
    const offset = used[rail];
    if (kind === "confirmed") used[rail] += label.width + 0.22;
    return { label, kind, rail, offset, start: OPENING + i * STEP, home: { x: 0, y: 0, tilt: 0, scale: 1 }, held: { x: 0, y: 0, scale: 1 } };
  });

  /** The message in reading order. Quoted phrases are the travellers above, so only their places are kept. */
  const pieces = messagePieces(message, rows).filter((piece) => /\w/.test(piece.text));
  const words = pieces.map((piece) => {
    const traveller = piece.quoted ? travellers[queue.findIndex((entry) => entry.from === piece.from)] : undefined;
    if (traveller) return { label: traveller.label, traveller };
    const label = add(new Label(piece.text, { font: fonts.client, size: TEXT_SIZE }, MUTED, MUTED, MUTED), 5);
    return { label, home: { x: 0, y: 0 } };
  });
  const claims = travellers.filter((t) => t.kind === "invented");
  const waiting = travellers.filter((t) => t.kind === "unclear");
  const heading = (text: string) => add(new Label(text, { font: fonts.ui, weight: 600, size: 0.3 }, SKY, SKY, SKY), 5);
  const wrote = heading("The client wrote");
  const guessed = heading("An AI would guess");
  const vague = heading("Too vague to promise");

  const lastStart = OPENING + (queue.length - 1) * STEP;
  const landed = OPENING + (queue.length - 1) * STEP + TRAVEL;
  const end = landed + SETTLE;
  let valueStart = 0;
  let sheetWidth = 1;
  let thrown: Thrown | null = null;
  let edge = 0;
  let rest = 0;
  let pan = 0;

  /** Sets the message in lines between the left edge and the glass, with the made-up claims below it. Returns its height. */
  function compose(left: number, right: number) {
    const { lineHeight } = view;
    let x = left;
    let line = 0;
    const fit = (label: Label) => Math.min(1, (right - left) / label.width);
    words.forEach((word, i) => {
      if (x + word.label.width > right && x > left) {
        x = left;
        line++;
      }
      const place = { x, y: -line * lineHeight + scatter(i) * 0.05 };
      if (word.traveller) word.traveller.home = { ...place, tilt: scatter(i + 80) * 0.025, scale: fit(word.label) };
      else word.home = place;
      x += word.label.width + WORD_SPACE;
    });
    const columns = right - left > 6.4 ? 2 : 1;
    const claimsAt = (line + 1) * lineHeight + 0.75;
    const height = claimsAt + Math.ceil(claims.length / columns) * lineHeight;
    const top = height / 2 - lineHeight / 2 - 0.2;
    for (const label of [wrote, guessed]) label.scale.setScalar(fit(label));
    wrote.place(left, top + 0.62, 0);
    guessed.place(left, top - claimsAt + 0.55, 0);
    for (const word of words) (word.traveller?.home ?? word.home!).y += top;
    claims.forEach((claim, i) => {
      // The right-hand claim leaves first, so none slides over its neighbour.
      const place = i % columns;
      const column = i - place + columns <= claims.length ? columns - 1 - place : place;
      claim.home = {
        x: left + column * Math.max(2.6, (right - left) * 0.5),
        y: top - claimsAt - Math.floor(i / columns) * lineHeight,
        tilt: i % 2 ? -0.03 : 0.03,
        scale: columns === 1 ? fit(claim.label) : 1,
      };
    });
    // Vague phrases queue in front of the glass, clear of the lines the confirmed ones travel along.
    waiting.forEach((phrase, i) => {
      const scale = fit(phrase.label);
      phrase.held = { x: right - phrase.label.width * scale, y: railY(3) + ((waiting.length - 1) / 2 - i) * view.lineHeight, scale };
    });
    vague.scale.setScalar(fit(vague));
    vague.place(right - vague.width * vague.scale.x, railY(3) + ((waiting.length - 1) / 2) * view.lineHeight + 0.66, 0);
    return height;
  }

  /** Acts out one thrown claim. Returns whether it is still moving. */
  function fly({ label, verdict, clock }: Thrown, light: (y: number, strength: number, tone: typeof SKY) => void): boolean {
    const y = railY(LINES - 1) - 0.06;
    const passes = verdict === "passed";
    const room = passes ? sheetWidth - 0.42 - valueStart : -GLASS_REACH + 0.3 - edge;
    const small = Math.min(1, room / label.width);
    label.scale.setScalar(small);
    label.set("uTime", clock);
    const width = label.width * small;
    const from = edge - width * 0.6;
    label.set("uOpacity", clamp(clock * 5));
    if (passes) {
      const x = mix(from, valueStart, easeOut(clamp(clock / 1.5)));
      label.place(x, y, 0);
      if (x < 0.1 && x + width > -0.1) light(y, 1, SKY);
      return clock < 1.5;
    }
    if (verdict === "vague") {
      const at = clamp(clock / 1.1);
      label.set("uHeld", clamp((clock - 0.7) / 0.4));
      label.place(mix(from, -GLASS_REACH - 0.2 - width, easeOut(at)), y, 0);
      if (at > 0.5) light(y, 1.4 - at, TONES.unclear);
      return at < 1;
    }
    const hit = 0.42;
    const stop = -GLASS_REACH - width + 0.35;
    const after = clock - hit;
    // It arrives at full speed, bounces off, is struck out, and drops.
    const bounce = after > 0 ? -0.55 * Math.sin(clamp(after / 0.5) * Math.PI * 0.5) : 0;
    const drop = clamp((after - 1.5) / 0.8);
    label.set("uReject", clamp(after / 0.28));
    label.rotation.z = after > 0 ? 0.05 * Math.sin(clamp(after / 0.5) * Math.PI) - drop * 0.2 : 0;
    label.place(after > 0 ? Math.max(edge, stop + bounce) : mix(from, stop, clamp(clock / hit) ** 2), y - drop * drop * 1.4, 0);
    label.set("uOpacity", Math.min(clamp(clock * 8), 1 - drop));
    if (after > 0 && after < 1.1) {
      const flare = Math.exp(-after * 3.4);
      light(y, flare, TONES.invented);
      light(y + after * 3.2, flare * 0.55, TONES.invented);
    }
    return after < 2.4;
  }

  return {
    scene,
    camera,
    duration: end,
    throwClaim(text, verdict) {
      if (thrown) {
        world.remove(thrown.label);
        thrown.label.release();
      }
      const tone = verdict === "passed" ? TONES.confirmed : verdict === "vague" ? TONES.unclear : TONES.invented;
      const label = add(new Label(text, { font: fonts.ui, weight: 500, size: 0.4 }, WHITE, INK, tone), 10);
      label.set("uUnderline", 1);
      if (verdict === "vague") label.set("uDashes", label.width * 5);
      thrown = { label, verdict, clock: 0 };
    },
    resize(width, height) {
      const aspect = width / height;
      view = width < 900 || aspect < 1.3 ? NARROW : WIDE;
      const spread = (tall: number) => {
        const half = (tall / 2) * aspect;
        // The gate stands left of centre, so the finished brief gets the room.
        const shift = half * view.shift;
        return { half, shift, left: -(half - shift) * 0.98 };
      };
      const right = -GLASS_REACH - 0.2;
      let tall = Math.max(view.height, view.width / aspect);
      // On a short screen the message wraps into more lines, so step back until its label fits too.
      tall = Math.max(tall, compose(spread(tall).left, right) + LABEL_ROOM);
      valueStart = RAIL_START + view.values;
      // The brief stays on screen once it is finished, so its longest line has to fit as well.
      const longest = valueStart + Math.max(3, ...used);
      const lineEnd = () => {
        const { half, shift } = spread(tall);
        const nearness = (longest * Math.sin(-view.yaw)) / (tall / 2 / Math.tan((FOV * Math.PI) / 360));
        return (longest * Math.cos(view.yaw) - shift) / (1 - nearness) / half;
      };
      while (lineEnd() > 0.9) tall *= 1.03;
      const { half, shift, left } = spread(tall);
      distance = tall / 2 / Math.tan((FOV * Math.PI) / 360);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      rest = -shift;
      pan = half * view.pan;
      edge = left;
      compose(left, right);
      const stretch = view.railGap / WIDE.railGap;
      slabs.forEach((slab) => slab.scale.setY(stretch));

      sheetWidth = longest + 0.42;
      sheet.resize(sheetWidth, railY(0) + view.railGap * 0.5 + 0.42, railY(LINES - 1) - 0.62);
      const points = Array.from({ length: LINES - 1 }, (_, rail) => {
        const y = railY(rail) - 0.34 * (view.values ? 1 : 1.2);
        return [RAIL_START, y, 0, sheetWidth - 0.42, y, 0];
      }).flat();
      rails.geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
      names.forEach((label, rail) => {
        label.scale.setScalar(view.nameSize);
        label.place(RAIL_START, railY(rail) + (view.values ? 0 : 0.5), 0);
      });
      yours.scale.setScalar(view.nameSize);
      yours.place(RAIL_START, railY(LINES - 1) - 0.06 + (view.values ? 0 : 0.5), 0);
      gaps.forEach((label, rail) => label?.place(valueStart, railY(rail), 0));
    },

    update(time, pointer, scroll, step) {
      const now = Math.min(time, end);
      const out = easeOut(clamp((now - SHEET_FROM) / SHEET_OUT));
      sheet.slide(out);
      sheet.light.set(pointer.x, pointer.y);
      const written = clamp((out - 0.55) / 0.4);
      // The lines run the full width, so they wait until the sheet is all the way out.
      rails.material.opacity = clamp((out - 0.94) / 0.06);
      yours.set("uOpacity", written);
      // What is left of the message fades once its last phrase has gone.
      const left = 1 - clamp((now - lastStart + 0.8) / 1.4);
      wrote.set("uOpacity", left);
      // Once phrases start to leave, the words around them step back, so nothing legible is crossed.
      const dim = 1 - 0.7 * clamp((now - OPENING + 0.3) / 0.8);
      vague.set("uOpacity", waiting.length > 0 ? 1 - left : 0);

      // The view starts centred on the message and turned towards it, and ends almost square to the sheet.
      const arrived = ease(clamp((now - TURN_FROM) / TURN));
      world.position.x = rest + pan * (1 - arrived);
      world.rotation.y = view.yaw * mix(1.5, 1, arrived) + pointer.x * 0.05 - scroll * 0.3;
      world.rotation.x = pointer.y * 0.02 + scroll * 0.05;
      camera.position.set(0, 0, distance - scroll * 0.8);
      slabs.forEach((slab) => slab.light.set(pointer.x, pointer.y));
      gate.contacts.forEach((contact) => contact.setY(0));

      let contact = 0;
      const light = (y: number, strength: number, tone: typeof SKY) => {
        if (contact >= MAX_CONTACTS) return;
        gate.contacts[contact].set(y / gate.scale.y, strength, 0, 0);
        gate.tones[contact].copy(tone);
        contact++;
      };

      const clear = rows.map(() => 1);
      travellers.forEach(({ label, kind, rail, offset, home, held, start }, i) => {
        const progress = clamp((now - start) / TRAVEL);
        const lift = ease(clamp(progress * 2.4));
        const homeY = home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03;
        // A phrase still waiting its turn is as quiet as the words around it, so the one on the move stands out.
        let opacity = mix(Math.max(0.4, dim), 1, clamp(progress * 8));
        label.scale.setScalar(mix(home.scale, 1, lift));

        if (kind === "invented") {
          // Stopped with its last letters in the glass, then struck out, then dropped.
          const struck = clamp((now - start - TRAVEL * 0.6) / 0.45);
          const drop = clamp((now - start - TRAVEL * 0.6 - 0.75) / 0.9);
          const stop = Math.max(edge, -GLASS_REACH - label.width + 0.35);
          const x = mix(home.x, stop, ease(clamp(progress * 1.7))) - 0.16 * Math.sin(struck * Math.PI);
          label.set("uReject", struck);
          label.rotation.z = home.tilt * (1 - lift) - drop * 0.16;
          opacity *= 1 - drop;
          label.place(x, homeY - drop * drop * 1.6, 0);
          if (struck > 0 && struck < 1) light(homeY, Math.sin(struck * Math.PI), TONES.invented);
        } else if (kind === "unclear") {
          const at = ease(clamp(progress * 1.5));
          label.set("uHeld", clamp((at - 0.6) / 0.4));
          label.scale.setScalar(at < 0.5 ? home.scale : held.scale);
          label.rotation.z = home.tilt * (1 - lift);
          // It fades out where it was and arrives at the glass from close by, so it never slides across other words.
          const leaving = at < 0.5;
          label.place(leaving ? home.x + at * 0.6 : held.x - (1 - at) * 1.4, leaving ? homeY : held.y, 0);
          opacity *= leaving ? 1 - clamp(at / 0.3) : clamp((at - 0.6) / 0.25);
          if (at > 0.6 && progress < 1) light(held.y, Math.sin(((at - 0.6) / 0.4) * Math.PI * 0.5) * (1 - progress) * 2, TONES.unclear);
        } else {
          const x = mix(home.x, valueStart + offset, ease(progress));
          label.rotation.z = home.tilt * (1 - lift);
          label.place(x, mix(homeY, railY(rail), lift), 0);
          if (x < 0.1 && x + label.width > -0.1) light(railY(rail), 0.9, SKY);
          // A name beside the phrases steps back while one crosses it.
          const over = view.values ? Math.min(x + label.width - RAIL_START, RAIL_START + names[rail].width - x) : 0;
          clear[rail] = Math.min(clear[rail], 1 - clamp(over * 2.5));
        }
        label.set("uTime", now);
        label.set("uOpacity", opacity);
      });
      names.forEach((label, rail) => label.set("uOpacity", clear[rail] * written));

      words.forEach(({ label, home }, i) => {
        if (!home) return;
        label.place(home.x, home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03, 0);
        label.set("uOpacity", left * dim);
      });

      const lastClaim = claims.at(-1);
      guessed.set("uOpacity", lastClaim ? 1 - clamp((now - lastClaim.start - TRAVEL * 0.6) / 0.6) : 0);
      const settled = clamp((now - landed) / SETTLE);
      gaps.forEach((label) => label?.set("uOpacity", settled));

      if (!thrown) return false;
      thrown.clock += step;
      const moving = fly(thrown, light);
      // Its line is only on the finished brief, so it leaves when the scene is wound back.
      if (now < end) thrown.label.set("uOpacity", 0);
      return moving;
    },
  };
}
