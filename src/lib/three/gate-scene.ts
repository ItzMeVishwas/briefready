import {
  BufferGeometry, Color, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, PerspectiveCamera, Scene,
} from "three";
import { TO_BE_CONFIRMED } from "../dimensions";
import { messagePieces, type StoryRow } from "../landing/story";
import { Label, rgb } from "./label";
import { MAX_CONTACTS, Slab } from "./slab";
import type { StageScene } from "./stage";

/**
 * The hero scene. A real message floats on the left. Its phrases lift out, pass through slabs of
 * dark glass, and dock on one of seven rails, one for each part of a brief. Claims the client never
 * made hit the glass, are struck out, and fall. Parts with no proof end as "To be confirmed".
 * It plays once and rests on the finished brief.
 */

const RAW = rgb("#CBD5E1");
const CLEAR = rgb("#F1F5F9");
const MUTED = rgb("#94A3B8");
const SKY = rgb("#38BDF8");
const TONES = { confirmed: rgb("#34D399"), unclear: rgb("#FBBF24"), invented: rgb("#FB7185") };

const FOV = 26;
/**
 * How much of the scene has to fit, for each shape of stage. A phone has no room beside the rails
 * for their names, so there the rails are further apart and each name sits above its phrases.
 */
const WIDE = { width: 16.4, height: 7.4, yaw: -0.32, railGap: 0.86, shift: 0.2, values: 2.75, nameSize: 1, lineHeight: 0.74 };
const NARROW = { width: 11.2, height: 13.4, yaw: -0.15, railGap: 1.42, shift: 0.34, values: 0, nameSize: 1.25, lineHeight: 0.62 };
const TEXT_SIZE = 0.46;
const WORD_SPACE = 0.06;
const SLAB_DEPTH = 2.9;
/** Where the front glass covers the plane the text travels in, seen at the angle above. */
const GLASS_REACH = 1.05;
const RAIL_START = 1.35;
/** Space above and below the message for its label, which perspective makes a little larger. */
const LABEL_ROOM = 2;

/** Time to read the message before its first phrase moves. */
const OPENING = 0.9;
const STEP = 0.75;
const TRAVEL = 2.4;
const SETTLE = 0.8;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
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
  /** A phrase wider than its column starts smaller, so it never begins inside the glass. */
  home: { x: number; y: number; tilt: number; scale: number };
  start: number;
}

export function createGateScene(
  message: string,
  rows: StoryRow[],
  invented: string[],
  fonts: { client: string; ui: string },
): StageScene {
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 100);
  const world = new Group();
  scene.add(world);

  const add = (label: Label, order: number) => {
    label.renderOrder = order;
    label.set("uGateIn", -GLASS_REACH);
    label.set("uGateOut", 0.1);
    world.add(label);
    return label;
  };

  const slabs = [-0.62, 0, 0.62].map((x, i) => {
    const main = i === 1;
    const slab = new Slab({ width: 0.1, height: main ? 6.3 : 5.7, depth: main ? SLAB_DEPTH : SLAB_DEPTH * 0.86 }, main ? 0.95 : 0.4);
    slab.position.x = x;
    world.add(slab);
    return slab;
  });
  const [, gate] = slabs;

  let view = WIDE;
  let distance = 16;
  const railY = (rail: number) => (3 - rail) * view.railGap;
  const rails = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, depthTest: false }));
  rails.renderOrder = 1;
  world.add(rails);

  const names = rows.map((row) => add(new Label(row.label, { font: fonts.ui, weight: 500, size: 0.24 }, MUTED, MUTED, MUTED), 2));
  const gaps = rows.map((row) =>
    // A vague phrase already marks its rail as open.
    row.confirmed.length + row.unclear.length > 0
      ? null
      : add(new Label(TO_BE_CONFIRMED, { font: fonts.ui, weight: 500, size: 0.32 }, TONES.invented, TONES.invented, TONES.invented), 2),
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
    const label = add(new Label(text, style, RAW, CLEAR, TONES[kind]), 10);
    label.set("uUnderline", 1);
    if (kind === "unclear") label.set("uDashes", label.width * 5);
    const offset = used[rail];
    if (kind !== "invented") used[rail] += label.width + 0.22;
    return { label, kind, rail, offset, start: OPENING + i * STEP, home: { x: 0, y: 0, tilt: 0, scale: 1 } };
  });

  /** The message in reading order. Quoted phrases are the travellers above, so only their places are kept. */
  const pieces = messagePieces(message, rows).filter((piece) => /\w/.test(piece.text));
  const words = pieces.map((piece) => {
    const traveller = piece.quoted ? travellers[queue.findIndex((entry) => entry.from === piece.from)] : undefined;
    if (traveller) return { label: traveller.label, traveller };
    const label = add(new Label(piece.text, { font: fonts.client, size: TEXT_SIZE }, MUTED, MUTED, MUTED), 5);
    label.set("uOpacity", 0.62);
    return { label, home: { x: 0, y: 0 } };
  });
  const claims = travellers.filter((t) => t.kind === "invented");
  const heading = (text: string) => add(new Label(text, { font: fonts.ui, weight: 600, size: 0.26 }, SKY, SKY, SKY), 5);
  const wrote = heading("The client wrote");
  const guessed = heading("An AI would guess");

  const landed = OPENING + (queue.length - 1) * STEP + TRAVEL;
  const end = landed + SETTLE;
  let valueStart = 0;
  let edge = 0;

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
    const columns = right - left > 4.6 ? 2 : 1;
    const claimsAt = (line + 1) * lineHeight + 0.75;
    const height = claimsAt + Math.ceil(claims.length / columns) * lineHeight;
    const top = height / 2 - lineHeight / 2 - 0.2;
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
    return height;
  }

  return {
    scene,
    camera,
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
      const longest = valueStart + Math.max(...used);
      const lineEnd = () => {
        const { half, shift } = spread(tall);
        const nearness = (longest * Math.sin(-view.yaw)) / (tall / 2 / Math.tan((FOV * Math.PI) / 360));
        return (longest * Math.cos(view.yaw) - shift) / (1 - nearness) / half;
      };
      while (lineEnd() > 0.95) tall *= 1.03;
      const { half, shift, left } = spread(tall);
      distance = tall / 2 / Math.tan((FOV * Math.PI) / 360);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      world.position.x = -shift;
      edge = left;
      compose(left, right);
      const stretch = view.railGap / WIDE.railGap;
      slabs.forEach((slab) => slab.scale.setY(stretch));

      const reach = half * 1.1 + shift;
      const near = new Color("#475569");
      const far = new Color("#080D1A");
      const points: number[] = [];
      const colors: number[] = [];
      rows.forEach((_, rail) => {
        points.push(1, railY(rail) - 0.34, 0, reach, railY(rail) - 0.34, 0);
        colors.push(...near.toArray(), ...far.toArray());
      });
      rails.geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
      rails.geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
      names.forEach((label, rail) => {
        label.scale.setScalar(view.nameSize);
        label.place(RAIL_START, railY(rail) + (view.values ? 0 : 0.5), 0);
      });
      gaps.forEach((label, rail) => label?.place(valueStart, railY(rail), 0));
    },

    update(time, pointer, scroll) {
      const now = Math.min(time, end);

      world.rotation.y = view.yaw + pointer.x * 0.07 - scroll * 0.3;
      world.rotation.x = pointer.y * 0.03 + scroll * 0.05;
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
      travellers.forEach(({ label, kind, rail, offset, home, start }, i) => {
        const progress = clamp((now - start) / TRAVEL);
        const lift = ease(clamp(progress * 2.4));
        const homeY = home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03;
        let opacity = 1;
        label.scale.setScalar(mix(home.scale, 1, lift));

        if (kind === "invented") {
          // Stopped with its last letters in the glass, then struck out, then dropped.
          const struck = clamp((now - start - TRAVEL * 0.6) / 0.45);
          const drop = clamp((now - start - TRAVEL * 0.6 - 0.75) / 0.9);
          const stop = Math.max(edge, -GLASS_REACH - label.width + 0.35);
          const x = mix(home.x, stop, ease(clamp(progress * 1.7))) - 0.16 * Math.sin(struck * Math.PI);
          label.set("uReject", struck);
          label.rotation.z = home.tilt * (1 - lift) - drop * 0.16;
          opacity = 1 - drop;
          label.place(x, homeY - drop * drop * 1.6, 0);
          if (struck > 0 && struck < 1) light(homeY, Math.sin(struck * Math.PI), TONES.invented);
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
      names.forEach((label, rail) => label.set("uOpacity", clear[rail]));

      words.forEach(({ label, home }, i) => {
        if (home) label.place(home.x, home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03, 0);
      });

      const lastClaim = claims.at(-1);
      guessed.set("uOpacity", lastClaim ? 1 - clamp((now - lastClaim.start - TRAVEL * 0.6) / 0.6) : 0);
      const settled = clamp((now - landed) / SETTLE);
      gaps.forEach((label) => label?.set("uOpacity", settled));
      return now < end;
    },
  };
}
