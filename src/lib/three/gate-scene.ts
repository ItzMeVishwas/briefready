import {
  BufferGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, PerspectiveCamera, Plane, Raycaster, Scene, Vector2,
  Vector3, WebGLRenderTarget,
} from "three";
import { TO_BE_CONFIRMED } from "../dimensions";
import { heroPhrases, messagePieces, type StoryRow } from "../landing/story";
import type { Verdict } from "../redteam/attacks";
import type { Theme } from "../theme/theme";
import { Label } from "./label";
import { createPalette, lineColor, repaint, type Tone } from "./palette";
import { Sheet } from "./sheet";
import { MAX_CONTACTS, Slab, type Behind } from "./slab";
import type { StageScene } from "./stage";

/**
 * The hero scene. A real message floats in space. A sheet slides out of a slab of glass, and
 * confirmed phrases pass through the glass onto it, sharpening letter by letter. Each lands on one of seven
 * lines, one for each part of a brief. Vague phrases are held in front of the glass: like everywhere else in the
 * product, they never reach the brief. Claims the client never made hit the glass, are struck out, and fall. They
 * are listed again beside the finished brief, so every phrase can be pointed at and asked about.
 * Parts with nothing confirmed end as "To be confirmed". It plays once, can be scrubbed, and rests on the
 * finished brief. The last line of the sheet is for claims the visitor throws at it.
 */

const FOV = 26;
/**
 * How much of the scene has to fit, for each shape of stage. A phone has no room beside the rails
 * for their names, so there the rails are further apart and each name sits above its phrases.
 */
const WIDE = { width: 16.4, height: 9.1, reach: Infinity, yaw: -0.26, railGap: 0.86, shift: 0.08, open: { yaw: -0.39, pan: (half: number) => half * 0.16, near: 1 }, values: 2.75, nameSize: 1, lineHeight: 0.74, list: 1 };
/**
 * A stage as wide as the window is much wider than it is tall: closer lines, so the type can be larger.
 * It opens facing the message, then turns to the brief.
 */
const PANORAMA = { ...WIDE, width: 17.4, height: 7.25, reach: 9.8, railGap: 0.63, shift: 0.02, open: { yaw: 0.2, pan: () => 4.1, near: 0.94 }, lineHeight: 0.64, list: 0.8 };
const NARROW = { width: 11.2, height: 13.8, reach: Infinity, yaw: -0.13, railGap: 1.42, shift: 0.34, open: { yaw: -0.195, pan: (half: number) => half * 0.26, near: 1 }, values: 0, nameSize: 1.25, lineHeight: 0.62, list: 1 };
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
const OPENING = 1.9;
/** The view turns towards the sheet as it comes out, before the first phrase lands on it. */
const TURN_FROM = 1;
const TURN = 2;
const SHEET_FROM = 1.6;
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
  kind: "confirmed" | "unclear" | "invented";
  rail: number;
  /** Distance from the start of the rail, after any phrase already on it. */
  offset: number;
  /** Where a vague phrase waits in front of the glass. */
  held: { x: number; y: number; scale: number };
  /** Where a struck-out guess is listed once the brief is finished. */
  listed: { x: number; y: number; scale: number };
  /** A phrase wider than its column starts smaller, so it never begins inside the glass. */
  home: { x: number; y: number; tilt: number; scale: number };
  start: number;
  /** The vague phrases that will come to wait where this one starts. */
  under: number[];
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
  /** Frames one phrase, by its place in `heroPhrases`. */
  focus: (phrase: number | null) => void;
  /** Changes every colour at once. Nothing moves. */
  paint: (theme: Theme) => void;
}

export function createGateScene(
  message: string,
  rows: StoryRow[],
  invented: string[],
  fonts: { client: string; ui: string },
  theme: Theme,
): GateStageScene {
  const tones = createPalette(theme);
  /** The colours of a label: before the glass, after it, and of its verdict. */
  const colors = (raw: Tone, clear: Tone = raw, tone: Tone = clear) => ({ raw: tones[raw], clear: tones[clear], tone: tones[tone], sky: tones.sky });
  /** The scene without its glass. The glass reads this picture to bend what is behind it. */
  const picture = new WebGLRenderTarget(1, 1, { samples: 4, depthBuffer: false });
  const behind: Behind = { picture: { value: picture.texture }, screen: new Vector2(1, 1) };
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
    const slab = new Slab({ width: 0.1, height: main ? 7.5 : 6.8, depth: main ? SLAB_DEPTH : SLAB_DEPTH * 0.84 }, main ? 0.9 : 0.35, tones, behind);
    slab.position.x = x;
    world.add(slab);
    return slab;
  });
  const [, gate] = slabs;

  let view = WIDE;
  let distance = 16;
  const railY = (rail: number) => ((LINES - 1) / 2 - rail) * view.railGap;
  const grid = wall();
  world.add(grid);
  const sheet = new Sheet(tones);
  sheet.renderOrder = 0.5;
  world.add(sheet);
  const rails = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ depthTest: false, transparent: true }));
  rails.renderOrder = 1;
  world.add(rails);

  const names = rows.map((row) => add(new Label(row.label, { font: fonts.ui, weight: 500, size: 0.27 }, colors("softInk")), 2));
  const yours = add(new Label("Your claim", { font: fonts.ui, weight: 600, size: 0.27 }, colors("sky")), 2);
  const gaps = rows.map((row) =>
    row.confirmed.length > 0
      ? null
      : add(new Label(TO_BE_CONFIRMED, { font: fonts.ui, weight: 500, size: 0.32 }, colors("gap")), 2),
  );

  const queue = heroPhrases(rows, invented);
  const used = rows.map(() => 0);
  const travellers = queue.map(({ text, kind, rail }, i): Traveller => {
    // The serif belongs to the client. A guess is set in the interface font, so it never looks like a quote.
    const style = kind === "invented" ? { font: fonts.ui, size: 0.38 } : { font: fonts.client, size: TEXT_SIZE };
    const label = add(new Label(text, style, colors("raw", kind === "invented" ? "invented" : "ink", kind)), 10);
    label.set("uUnderline", 1);
    if (kind === "unclear") label.set("uDashes", label.width * 5);
    const offset = used[rail];
    if (kind === "confirmed") used[rail] += label.width + 0.22;
    return { label, kind, rail, offset, under: [], start: OPENING + i * STEP, home: { x: 0, y: 0, tilt: 0, scale: 1 }, held: { x: 0, y: 0, scale: 1 }, listed: { x: 0, y: 0, scale: 1 } };
  });

  /** The message in reading order. Quoted phrases are the travellers above, so only their places are kept. */
  const pieces = messagePieces(message, rows).filter((piece) => /\w/.test(piece.text));
  const words = pieces.map((piece) => {
    const traveller = piece.quoted ? travellers[queue.findIndex((entry) => entry.from === piece.from)] : undefined;
    if (traveller) return { label: traveller.label, traveller };
    const label = add(new Label(piece.text, { font: fonts.client, size: TEXT_SIZE }, colors("raw")), 5);
    return { label, home: { x: 0, y: 0 }, under: [] as number[] };
  });
  const claims = travellers.filter((t) => t.kind === "invented");
  const waiting = travellers.filter((t) => t.kind === "unclear");
  const heading = (text: string) => {
    const label = add(new Label(text, { font: fonts.ui, weight: 600, size: 0.3 }, colors("sky")), 5);
    label.set("uHeld", 1); // at full strength on the dark side
    return label;
  };
  const wrote = heading("The client wrote");
  const guessed = heading("An AI would guess");
  const vague = heading("Too vague to promise");
  const refused = heading("Not in the message");

  const lastStart = OPENING + (queue.length - 1) * STEP;
  const landed = OPENING + (queue.length - 1) * STEP + TRAVEL;
  const end = landed + SETTLE;
  let valueStart = 0;
  let sheetWidth = 1;
  let thrown: Thrown | null = null;
  let edge = 0;
  let rest = 0;
  let pan = 0;
  /** How far the vague phrases move down at the end, to make room for the list of refused guesses above them. */
  let makeRoom = 0;
  /** Where the camera ends up: once the message has gone, it moves in on what is left. */
  let close = { distance: 16, shift: 0 };
  let vagueTop = 0;
  let focused: number | null = null;
  const rims = travellers.map(() => 0);
  const ray = new Raycaster();
  const spot = new Vector3();
  const flat = new Plane();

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
    // The two lists in front of the glass end above the last line, which is kept for the visitor's own claim.
    const row = view.lineHeight * view.list;
    // Vague phrases queue in front of the glass, clear of the lines the confirmed ones travel along.
    waiting.forEach((phrase, i) => {
      const scale = fit(phrase.label);
      phrase.held = { x: right - phrase.label.width * scale, y: railY(3) + ((waiting.length - 1) / 2 - i) * row, scale };
    });
    vague.scale.setScalar(fit(vague));
    const vagueAt = railY(3) + ((waiting.length - 1) / 2) * row + 0.66 * view.list;
    vague.place(right - vague.width * vague.scale.x, vagueAt, 0);
    vagueTop = vagueAt;
    refused.scale.setScalar(fit(refused));
    const listTop = railY(0) + 0.62;
    refused.place(right - refused.width * refused.scale.x, listTop, 0);
    claims.forEach((claim, i) => {
      const scale = Math.min(0.9, fit(claim.label));
      claim.listed = { x: right - claim.label.width * scale, y: listTop - (0.6 + i * 0.54) * view.list, scale };
    });
    makeRoom = Math.max(0, vagueAt - (listTop - (0.6 + (claims.length - 1) * 0.54 + 0.85) * view.list));
    // Words that a waiting phrase will stand on have to be gone by the time it gets there.
    const covers = (label: Label, at: { x: number; y: number }, scale = 1) =>
      waiting.flatMap(({ label: over, held }, i) =>
        Math.abs(held.y - at.y) < 0.55 && held.x < at.x + label.width * scale && at.x < held.x + over.width * held.scale ? [i] : [],
      );
    for (const word of words) if (word.home) word.under = covers(word.label, word.home);
    travellers.forEach((t) => (t.under = covers(t.label, t.home, t.home.scale).filter((i) => waiting[i] !== t)));
    return height;
  }

  /** The nearest view that still holds the finished brief, the glass and the lists beside it. */
  function closeUp(aspect: number): typeof close {
    const half = Math.tan((FOV * Math.PI) / 360);
    const top = sheet.position.y + sheet.size.y / 2;
    const bottom = sheet.position.y - sheet.size.y / 2;
    const reach = (gate.scale.y * 7.5) / 2;
    const first = Math.min(-GLASS_REACH - 3, ...claims.map((t) => t.listed.x), ...waiting.map((t) => t.held.x), refused.position.x, vague.position.x);
    const corners = [
      [first, top, 0], [first, bottom, 0], [sheetWidth, top, 0], [sheetWidth, bottom, 0],
      [0, reach, SLAB_DEPTH / 2], [0, -reach, SLAB_DEPTH / 2],
    ];
    const seen = (from: number, shift: number) =>
      corners.map(([x, y, z]) => {
        const away = from - (z * Math.cos(view.yaw) - x * Math.sin(view.yaw));
        return { x: (x * Math.cos(view.yaw) + z * Math.sin(view.yaw) + shift) / away / half / aspect, y: y / away / half };
      });
    for (let from = distance * 0.55; from < distance; from *= 1.02) {
      let shift = rest;
      for (let i = 0; i < 4; i++) {
        const xs = seen(from, shift).map((p) => p.x);
        shift -= ((Math.min(...xs) + Math.max(...xs)) / 2) * from * half * aspect;
      }
      if (seen(from, shift).every((p) => Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.95)) return { distance: from, shift };
    }
    return { distance, shift: rest };
  }

  /** Acts out one thrown claim. Returns whether it is still moving. */
  function fly({ label, verdict, clock }: Thrown, light: (y: number, strength: number, tone: Vector3) => void): boolean {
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
      if (x < 0.1 && x + width > -0.1) light(y, 1, tones.sky);
      return clock < 1.5;
    }
    if (verdict === "vague") {
      const at = clamp(clock / 1.1);
      label.set("uHeld", clamp((clock - 0.7) / 0.4));
      label.place(mix(from, -GLASS_REACH - 0.2 - width, easeOut(at)), y, 0);
      if (at > 0.5) light(y, 1.4 - at, tones.unclear);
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
      light(y, flare, tones.invented);
      light(y + after * 3.2, flare * 0.55, tones.invented);
    }
    return after < 2.4;
  }

  const paint = (next: Theme) => {
    repaint(tones, next);
    grid.material.color.copy(lineColor(next, "grid"));
    rails.material.color.copy(lineColor(next, "rail"));
    slabs.forEach((slab) => slab.outline.material.color.copy(lineColor(next, "rim")));
  };
  paint(theme);

  return {
    scene,
    camera,
    duration: end,
    paint,
    beforeFrame(renderer) {
      renderer.getDrawingBufferSize(behind.screen);
      picture.setSize(behind.screen.x, behind.screen.y);
      slabs.forEach((slab) => (slab.visible = false));
      renderer.setRenderTarget(picture);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      slabs.forEach((slab) => (slab.visible = true));
    },
    dispose() {
      picture.dispose();
    },
    focus(phrase) {
      focused = phrase;
    },
    pick(x, y) {
      ray.setFromCamera(new Vector2(x, y), camera);
      flat.setFromNormalAndCoplanarPoint(new Vector3(0, 0, 1).transformDirection(world.matrixWorld), world.position);
      if (!ray.ray.intersectPlane(flat, spot)) return null;
      world.worldToLocal(spot);
      // Boxes rather than the planes themselves: a plane is taller than its text and overlaps the line above.
      let best: number | null = null;
      let nearest = 0.36;
      travellers.forEach(({ label }, i) => {
        const along = spot.x - label.position.x;
        const away = Math.abs(spot.y - label.position.y) / label.scale.x;
        if (label.opacity < 0.3 || along < -0.1 || along > label.width * label.scale.x + 0.1 || away > nearest) return;
        best = i;
        nearest = away;
      });
      return best;
    },
    throwClaim(text, verdict) {
      if (thrown) {
        world.remove(thrown.label);
        thrown.label.release();
      }
      const tone = verdict === "passed" ? "confirmed" : verdict === "vague" ? "unclear" : "invented";
      const label = add(new Label(text, { font: fonts.ui, weight: 500, size: 0.4 }, colors("thrown", "ink", tone)), 10);
      label.set("uUnderline", 1);
      if (verdict === "vague") label.set("uDashes", label.width * 5);
      thrown = { label, verdict, clock: 0 };
    },
    resize(width, height) {
      const aspect = width / height;
      view = width < 600 || aspect < 1.15 ? NARROW : aspect > 2.1 ? PANORAMA : WIDE;
      const spread = (tall: number) => {
        const half = (tall / 2) * aspect;
        // The gate stands left of centre, so the finished brief gets the room.
        const shift = half * view.shift;
        return { half, shift, left: Math.max(-view.reach, -(half - shift) * 0.98) };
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
      pan = view.open.pan(half);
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
      close = closeUp(aspect);
    },

    update(time, pointer, scroll, step) {
      const now = Math.min(time, end);
      const out = easeOut(clamp((now - SHEET_FROM) / SHEET_OUT));
      sheet.slide(out);
      sheet.light.set(pointer.x, pointer.y);
      // On a phone the labels reach the edge of the sheet, so they wait until it is nearly all out.
      const written = clamp((out - (view.values ? 0.55 : 0.9)) / (view.values ? 0.4 : 0.1));
      // The lines run the full width, so they wait until the sheet is all the way out.
      rails.material.opacity = clamp((out - 0.94) / 0.06);
      yours.set("uOpacity", written);
      // What is left of the message fades once its last phrase has gone.
      const left = 1 - clamp((now - lastStart + 0.8) / 1.4);
      wrote.set("uOpacity", left);
      // Once phrases start to leave, the words around them step back, so nothing legible is crossed.
      const dim = 1 - 0.76 * clamp((now - OPENING + 0.3) / 0.8);
      vague.set("uOpacity", waiting.length > 0 ? 1 - left : 0);
      const listed = claims.length > 0 ? ease(clamp((now - landed) / SETTLE)) : 0;
      refused.set("uOpacity", listed);
      vague.position.y = vagueTop - makeRoom * listed;
      const arrival = waiting.map(({ start }) => clamp((ease(clamp(((now - start) / TRAVEL) * 1.5)) - 0.35) / 0.2));
      const covered = (under: number[]) => 1 - Math.max(0, ...under.map((i) => arrival[i]));
      /** Where each confirmed phrase is while it leaves the message. What it crosses there steps back. */
      const flights = travellers.flatMap(({ label, kind, rail, offset, home, start }) => {
        const progress = clamp((now - start) / TRAVEL);
        if (kind !== "confirmed" || progress === 0 || progress === 1) return [];
        return [{ x: mix(home.x, valueStart + offset, ease(progress)), y: mix(home.y, railY(rail), ease(clamp(progress * 2.4))), width: label.width, label, strength: clamp(progress * 8) }];
      });
      const passed = (label: Label, x: number, y: number) =>
        1 - 0.95 * Math.max(0, ...flights.map((f) => {
          if (f.label === label || f.x > x + label.width || f.x + f.width < x) return 0;
          return clamp((0.75 - Math.abs(f.y - y)) / 0.3) * f.strength;
        }));
      let easing = false;

      // The view starts centred on the message, and ends almost square to the sheet.
      const arrived = ease(clamp((now - TURN_FROM) / TURN));
      const near = ease(clamp((now - lastStart - 0.4) / (end - lastStart - 0.4)));
      world.position.x = mix(rest + pan * (1 - arrived), close.shift, near);
      world.rotation.y = mix(view.open.yaw, view.yaw, arrived) + pointer.x * 0.05 - scroll * 0.3;
      world.rotation.x = pointer.y * 0.02 + scroll * 0.05;
      camera.position.set(0, 0, mix(distance * mix(view.open.near, 1, arrived), close.distance, near) - scroll * 0.8);
      slabs.forEach((slab) => slab.light.set(pointer.x, pointer.y));
      gate.contacts.forEach((contact) => contact.setY(0));

      let contact = 0;
      const light = (y: number, strength: number, tone: Vector3) => {
        if (contact >= MAX_CONTACTS) return;
        gate.contacts[contact].set(y / gate.scale.y, strength, 0, 0);
        gate.tones[contact].copy(tone);
        contact++;
      };

      const clear = rows.map(() => 1);
      travellers.forEach(({ label, kind, rail, offset, home, held, listed: place, start, under }, i) => {
        const progress = clamp((now - start) / TRAVEL);
        const lift = ease(clamp(progress * 2.4));
        const homeY = home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03;
        // A phrase still waiting its turn is as quiet as the words around it, so the one on the move stands out.
        let opacity = mix(Math.max(0.4, dim) * covered(under) * (progress === 0 ? Math.max(0.4, passed(label, home.x, home.y)) : 1), 1, clamp(progress * 8));
        label.scale.setScalar(mix(home.scale, 1, lift));

        if (kind === "invented") {
          // Stopped with its last letters in the glass, then struck out, then dropped.
          const struck = clamp((now - start - TRAVEL * 0.6) / 0.45);
          const drop = clamp((now - start - TRAVEL * 0.6 - 0.75) / 0.9);
          const stop = Math.max(edge, -GLASS_REACH - label.width + 0.35);
          const x = mix(home.x, stop, ease(clamp(progress * 1.7))) - 0.16 * Math.sin(struck * Math.PI);
          label.set("uReject", struck);
          label.rotation.z = home.tilt * (1 - lift) - drop * 0.16;
          opacity *= 1 - clamp(drop * 3);
          label.place(x, homeY - drop * drop * 1.6, 0);
          if (struck > 0 && struck < 1) light(homeY, Math.sin(struck * Math.PI), tones.invented);
          if (listed > 0) {
            label.rotation.z = 0;
            label.scale.setScalar(place.scale);
            label.place(place.x - (1 - listed) * 0.5, place.y, 0);
            opacity = listed;
          }
        } else if (kind === "unclear") {
          const at = ease(clamp(progress * 1.5));
          label.set("uHeld", clamp((at - 0.6) / 0.4));
          label.scale.setScalar(at < 0.5 ? home.scale : held.scale);
          label.rotation.z = home.tilt * (1 - lift);
          // It fades out where it was and arrives at the glass from close by, so it never slides across other words.
          const leaving = at < 0.5;
          label.place(leaving ? home.x + at * 0.6 : held.x - (1 - at) * 1.4, leaving ? homeY : held.y - makeRoom * listed, 0);
          opacity *= leaving ? (1 - clamp(at / 0.3)) * covered(under) : clamp((at - 0.6) / 0.25);
          if (at > 0.6 && progress < 1) light(held.y, Math.sin(((at - 0.6) / 0.4) * Math.PI * 0.5) * (1 - progress) * 2, tones.unclear);
        } else {
          const x = mix(home.x, valueStart + offset, ease(progress));
          label.rotation.z = home.tilt * (1 - lift);
          label.place(x, mix(homeY, railY(rail), lift), 0);
          if (x < 0.1 && x + label.width > -0.1) light(railY(rail), 0.9, tones.sky);
          // A name beside the phrases steps back while one crosses it.
          const over = view.values ? Math.min(x + label.width - RAIL_START, RAIL_START + names[rail].width - x) : 0;
          clear[rail] = Math.min(clear[rail], 1 - clamp(over * 2.5));
        }
        const wanted = focused === i ? 1 : 0;
        const rim = rims[i] + (wanted - rims[i]) * (1 - Math.exp(-step / 0.07));
        rims[i] = Math.abs(wanted - rim) < 0.01 ? wanted : rim;
        if (rims[i] !== wanted) easing = true;
        label.set("uRim", rims[i]);
        label.set("uTime", now);
        label.set("uOpacity", opacity > 0.3 ? mix(opacity, 1, rims[i]) : opacity);
      });
      names.forEach((label, rail) => label.set("uOpacity", clear[rail] * written));

      words.forEach(({ label, home, under }, i) => {
        if (!home) return;
        label.place(home.x, home.y + Math.sin(now * 0.6 + i * 1.7) * 0.03, 0);
        label.set("uOpacity", left * dim * covered(under ?? []) * passed(label, home.x, home.y));
      });

      const lastClaim = claims.at(-1);
      guessed.set("uOpacity", lastClaim ? 1 - clamp((now - lastClaim.start - TRAVEL * 0.6) / 0.6) : 0);
      const settled = clamp((now - landed) / SETTLE);
      gaps.forEach((label) => label?.set("uOpacity", settled));

      if (!thrown) return easing;
      thrown.clock += step;
      const moving = fly(thrown, light);
      // Its line is only on the finished brief, so it leaves when the scene is wound back.
      if (now < end) thrown.label.set("uOpacity", 0);
      return moving || easing;
    },
  };
}

/** Faint squared paper far behind the scene, one square for each line of the brief. It fades out before its edges. */
function wall(): LineSegments<BufferGeometry, LineBasicMaterial> {
  const places: number[] = [];
  const colors: number[] = [];
  const reach = { x: 14, y: 8 };
  const line = (from: [number, number], to: [number, number]) => {
    // Cut into short pieces, so the fade can follow the line.
    const cuts = 16;
    for (let i = 0; i < cuts; i++) {
      for (const t of [i / cuts, (i + 1) / cuts]) {
        const x = mix(from[0], to[0], t);
        const y = mix(from[1], to[1], t);
        places.push(x, y, -3.2);
        colors.push(1, 1, 1, clamp(1 - Math.hypot(x / reach.x, y / reach.y)) ** 1.5);
      }
    }
  };
  const gap = WIDE.railGap * 1.5;
  for (let x = -Math.floor(reach.x / gap) * gap; x <= reach.x; x += gap) line([x, -reach.y], [x, reach.y]);
  for (let y = -Math.floor(reach.y / gap) * gap; y <= reach.y; y += gap) line([-reach.x, y], [reach.x, y]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(places, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 4));
  const grid = new LineSegments(geometry, new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, depthTest: false, depthWrite: false }));
  grid.renderOrder = -1;
  return grid;
}
