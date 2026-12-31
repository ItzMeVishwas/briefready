import { CanvasTexture, LinearMipmapLinearFilter, ShaderMaterial, Vector2, Vector3, Vector4 } from "three";
import type { Palette } from "./palette";
import { STUDIO, studioUniforms } from "./studio";
import { partStart, shorten } from "./words";

export const BARS = 7;
/** What a bar measures, and where its words stand in it. Places are in pixels of a row that is 160 high. */
export interface Shape {
  /** Half of a bar's width, height and depth. */
  half: Vector3;
  gap: number;
  name: { size: number; x: number; y: number };
  line: { size: number; x: number; y: number };
}
export const WIDE: Shape = { half: new Vector3(3.25, 0.32, 1.15), gap: 0.14, name: { size: 53, x: 48, y: 98 }, line: { size: 96, x: 630, y: 80 } };
/** For the workspace, where the bars stand smaller, so their names are written larger. */
export const DESK: Shape = { half: new Vector3(3.25, 0.34, 1.15), gap: 0.12, name: { size: 55, x: 44, y: 99 }, line: { size: 94, x: 636, y: 80 } };
export const COLUMN: Shape = { half: new Vector3(1.86, 0.36, 0.8), gap: 0.13, name: { size: 45, x: 34, y: 54 }, line: { size: 76, x: 34, y: 112 } };
/** For a phone: shorter bars, with the name of the part above what the client said. */
export const TALL: Shape = { half: new Vector3(1.72, 0.36, 0.8), gap: 0.14, name: { size: 44, x: 34, y: 54 }, line: { size: 76, x: 34, y: 112 } };

/** How far away a camera has to stand for all bars to fit into a part of the stage. All sizes are in pixels. */
export function distanceFor({ half, gap }: Shape, stage: { width: number; height: number }, part: { width: number; height: number }, yaw: number, fov: number) {
  const tan = Math.tan((fov * Math.PI) / 360);
  const across = (half.x * Math.cos(yaw) + half.z * Math.sin(Math.abs(yaw))) * 2.12;
  const up = BARS * (half.y * 2 + gap) * 1.08 + half.z * 0.3;
  // The front of the bars is nearer than their middle.
  return Math.max((across / (tan * 2)) * (stage.height / part.width), (up / (tan * 2)) * (stage.height / part.height)) + half.z * 0.7;
}
const EDGE = 0.05;
/** How deep behind the front face the words are engraved. */
const DEEP = 0.16;

const VERTEX = /* glsl */ `
  varying vec3 vPlace;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPlace = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/**
 * Seven bars of glass on a polished floor, traced ray by ray. A ray bends as it enters a bar, loses a little light on
 * the way through, bends again as it leaves, and goes on to the next bar or to the floor, which sends it back up. So the
 * bars are seen through each other and in the floor, and the words inside them bend like everything else.
 * A bar that is still open is not glass yet: rays pass straight through, and only its cut edges are drawn.
 */
const FRAGMENT = /* glsl */ `
  uniform vec3 uMiddle[${BARS}];
  uniform vec3 uTone[${BARS}];
  /** x: how much of it is glass. y: how far light has come from its left end. z: how brightly its edges are lit. w: how much of it is there. */
  uniform vec4 uState[${BARS}];
  /** Where something struck its front face. x: the place along it. y: seconds since. z: how strongly. w: whether its gap is named. */
  uniform vec4 uMark[${BARS}];
  uniform vec3 uStruck[${BARS}];
  /** The colour of all the light in the glass. */
  uniform vec3 uSum;
  uniform vec3 uHalf;
  uniform float uFloor;
  uniform float uPixel;
  uniform float uShine;
  uniform sampler2D uWords;
  uniform float uWordsLod;
  uniform vec3 uDesk;
  uniform vec3 uInk;
  uniform vec3 uSoft;
  uniform vec3 uGap;
  uniform vec3 uPool;
  uniform float uDark;
  uniform float uLamp;
  uniform float uDrift;
  /** How clearly the far edges of an open bar show through it. */
  uniform float uFar;
  uniform vec3 uPale;
  varying vec3 vPlace;
  ${STUDIO}

  /** The bar a ray meets first, or -1. */
  int ahead(vec3 from, vec3 dir, out float far) {
    vec3 inverse = 1.0 / dir;
    vec3 reach = abs(inverse) * uHalf;
    int found = -1;
    far = 1e5;
    for (int i = 0; i < ${BARS}; i++) {
      vec3 middle = (uMiddle[i] - from) * inverse;
      vec3 near = middle - reach;
      vec3 back = middle + reach;
      float enters = max(near.x, max(near.y, near.z));
      float leaves = min(back.x, min(back.y, back.z));
      if (enters > 0.0005 && enters < leaves && enters < far) {
        far = enters;
        found = i;
      }
    }
    return found;
  }
  /** The room, with one wide lamp behind the bars. Their tops mirror it, which is what shows them to be polished. */
  vec3 room(vec3 dir) {
    vec2 at = vec2(atan(dir.x, -dir.z) - uLight.x * 0.12, asin(clamp(dir.y, -1.0, 1.0)));
    // Glass spreads the colours a little, which shows at the ends of a highlight.
    vec2 spread = vec2(0.05, 0.022);
    vec3 wide = vec3(lamp(at + spread, vec2(0.12, 0.42), vec2(0.62, 0.13), 0.16), lamp(at, vec2(0.12, 0.42), vec2(0.62, 0.13), 0.16), lamp(at - spread, vec2(0.12, 0.42), vec2(0.62, 0.13), 0.16));
    return studio(dir) + uKey * wide * uLamp;
  }
  /** Light gathered by the glass, as it lies on the floor in front of it. */
  float caustic(vec2 at) {
    vec2 p = mod(at * 1.15, 6.28318) - 250.0;
    vec2 i = p;
    float c = 1.0;
    for (int n = 0; n < 4; n++) {
      float t = uDrift * (1.0 - 3.5 / float(n + 1));
      i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + t) * 200.0), p.y / (cos(i.y + t) * 200.0)));
    }
    c = 1.17 - pow(c / 4.0, 1.4);
    return clamp(pow(abs(c), 8.0), 0.0, 1.0);
  }
  /**
   * On a dark page glass is seen by the light it gives off. On a pale one it is seen by the light it takes away: the
   * middle stays clear, and the cut edges, where a ray has the longest way through, are deep in colour.
   */
  vec3 vivid(vec3 tone) {
    return min(tone * 1.4, vec3(1.0));
  }
  vec3 taken(vec3 tone) {
    vec3 lost = 1.0 - tone;
    return lost - min(lost.r, min(lost.g, lost.b)) * 0.82;
  }
  /** The outward direction of the surface, rounded where two faces meet. */
  vec3 surface(vec3 at) {
    return normalize(sign(at) * max(abs(at) - uHalf + ${EDGE.toFixed(3)}, vec3(0.0)) + sign(at) * 1e-6);
  }
  /** How far a place on the surface is from the nearest cut edge. */
  float toEdge(vec3 at) {
    vec3 gap = uHalf - abs(at);
    return gap.x + gap.y + gap.z - min(gap.x, min(gap.y, gap.z)) - max(gap.x, max(gap.y, gap.z));
  }
  vec3 words(int bar, vec3 at, float shown, float blur) {
    vec2 uv = vec2(at.x / uHalf.x, at.y / uHalf.y) * 0.5 + 0.5;
    uv.y = (float(${BARS - 1} - bar) + uv.y) / ${BARS}.0;
    vec3 ink = textureLod(uWords, uv, uWordsLod + blur).rgb;
    // The client's words slide in from the end where the light enters.
    float slid = uv.x + (1.0 - uState[bar].y) * 0.16;
    float said = textureLod(uWords, vec2(slid, uv.y), uWordsLod + blur).g * step(slid, 1.0);
    return vec3(ink.r, said * shown, ink.b * (1.0 - shown) * uMark[bar].w) * uState[bar].w;
  }

  void main() {
    vec3 dir = normalize(vPlace - cameraPosition);
    vec3 from = vPlace - dir * 0.06;
    vec3 color = vec3(0.0);
    vec3 left = vec3(1.0);
    int bar = -1;
    bool mirrored = false;
    bool ended = false;

    for (int turn = 0; turn < 18; turn++) {
      if (bar < 0) {
        float far;
        int next = ahead(from, dir, far);
        float down = dir.y < 0.0 ? (uFloor - from.y) / dir.y : 1e5;
        if (down < far && !mirrored) {
          from += dir * down;
          // Smaller stacks stand on smaller stages, so the light on the floor is measured by the stack.
          float wide = 3.25 / uHalf.x;
          vec2 pool = from.xz * vec2(0.24 * wide, 0.42);
          float lit = exp(-dot(pool, pool));
          vec2 under = max(abs(from.xz) - uHalf.xz * 0.9, 0.0);
          float beneath = exp(-dot(under, under) * 5.0) * uShine;
          // Light through glass brightens a dark floor, and tints a pale one.
          vec3 dim = uDesk + uPool * lit * uShine * 0.45 + uSum * beneath * uShine * 0.2;
          // On a pale floor the stack throws a soft shadow, and the light that went through it is tinted.
          vec2 fallen = vec2(from.x * 0.3 * wide - 0.12, (from.z - uHalf.z * 0.55) * 0.52);
          float shade = exp(-dot(fallen, fallen) * 1.7) * 0.16 + beneath * 0.2;
          vec3 pale = uDesk * (1.0 - shade * vec3(1.0, 0.86, 0.6)) * mix(vec3(1.0), mix(vivid(uSum), vec3(1.0), 0.5), beneath * 0.6 + lit * uShine * 0.16);
          // The lamp stands behind the bars, so what they gather falls towards the reader.
          vec2 fall = vec2(from.x * 0.25 * wide, (from.z - uHalf.z - 0.75) * 0.6);
          float gathered = exp(-dot(fall, fall) * 1.35) * uShine;
          // The shadow of clear glass is a pool of its own colour, and the light it bends draws bright lines in it.
          float web = gathered > 0.02 ? caustic(from.xz * vec2(1.0, 1.35)) * gathered : 0.0;
          dim += uSum * gathered * 0.1 + mix(uSum, uPale, 0.35) * web * 0.62;
          pale *= mix(vec3(1.0), vivid(uSum), gathered * 0.5);
          pale = mix(pale, mix(vivid(uSum), vec3(1.0), 0.9), min(1.0, web * 1.25));
          // What the floor gives back is fainter the straighter one looks at it, and fades towards its far end.
          float gives = mix(0.2, 0.7, pow(1.0 + dir.y, 3.0)) * lit;
          color += left * mix(pale * (1.0 - gives), dim, uDark);
          left *= gives;
          dir.y = -dir.y;
          from.y += 0.001;
          mirrored = true;
          continue;
        }
        if (next < 0) {
          vec3 beyond = mix(uDesk, studio(dir), 0.13);
          color += left * mix(uDesk, beyond, uDark);
          ended = true;
          break;
        }
        from += dir * far;
        if (mirrored) left *= exp(-(from.y - uFloor) * 0.5);
        bar = next;
        vec3 at = from - uMiddle[bar];
        vec4 state = uState[bar];
        vec3 normal = surface(at);
        float facing = clamp(-dot(normal, dir), 0.0, 1.0);
        float shine = (mix(0.085, 0.05, uDark) + mix(0.8, 0.95, uDark) * pow(1.0 - facing, 5.0)) * state.x;
        color += left * shine * room(reflect(dir, normal));
        // The cut edge: a fine line, dashed while the bar is open. On a side seen from a low angle it has to be wider to stay whole.
        float fine = uPixel / mix(1.0, clamp(facing, 0.3, 1.0), state.x);
        float line = 1.0 - smoothstep(fine * 0.7, fine * 1.9, toEdge(at));
        float dash = step(fract((at.x + at.z + at.y) * 3.2), 0.56);
        // On a pale page a dash alone looks like a cutting line, so a fine edge runs under it.
        float open = mix(0.34 + dash * 0.5, dash * 0.6, uDark);
        float drawn = line * mix(mix(open, 0.95 * dash, state.z), mix(0.72, 0.62, uDark), state.x) * state.w;
        if (uDark < 0.5) {
          // A part that is still open is a frosted pane: there is a place for it, and nothing in it yet.
          // Its top is the brightest side and its end the darkest, or seven of them run together into one block.
          bool top = normal.y > 0.5, front = normal.z > 0.5;
          float low = 0.5 - 0.5 * at.y / uHalf.y;
          float frost = (1.0 - state.x) * state.w * (top ? 0.86 : front ? 0.6 : 0.5);
          vec3 milk = mix(vec3(1.0), vivid(uTone[bar]), (top ? 0.02 : front ? 0.05 + low * low * 0.13 : 0.2) + state.z * 0.08);
          color += left * milk * (top ? 1.0 : front ? 0.985 : 0.94) * frost;
          left *= 1.0 - frost;
          // The bevel beside a cut edge catches the window.
          float bevel = smoothstep(fine * 1.6, fine * 2.6, toEdge(at)) * (1.0 - smoothstep(fine * 3.0, fine * 5.5, toEdge(at))) * smoothstep(0.12, 0.4, facing);
          bevel *= mix(0.4, 0.55, state.x) * state.w;
          color += left * bevel;
          left *= 1.0 - bevel;
        }
        vec4 mark = uMark[bar];
        if (mark.z > 0.001 && normal.z > 0.5) {
          // A ring runs along the face from where it was struck.
          vec2 off = at.xy - vec2(mark.x, 0.0);
          float away = length(off);
          float ring = exp(-pow((away - mark.y * 5.0) * 2.6, 2.0)) * 0.7 + exp(-away * away * 1.4 - mark.y * 5.0);
          color += left * uStruck[bar] * ring * mark.z;
        }
        color += left * mix(mix(mix(uTone[bar], vivid(uTone[bar]), 0.5), uTone[bar] * 0.72, state.x), mix(uTone[bar], uPale, state.x * 0.55), uDark) * drawn;
        left *= (1.0 - shine) * (1.0 - drawn);
        dir = normalize(mix(dir, refract(dir, normal, 1.0 / 1.46), state.x));
        continue;
      }

      vec3 at = from - uMiddle[bar];
      vec4 state = uState[bar];
      vec3 tone = uTone[bar];
      vec3 reach = (sign(dir) * uHalf - at) / (dir + sign(dir) * 1e-5);
      float path = max(0.0, min(reach.x, min(reach.y, reach.z)));
      // The words stand in one plane just behind the front face.
      float crosses = (uHalf.z - ${DEEP.toFixed(3)} - at.z) / dir.z;
      // The reader sees them through the front, where they are drawn apart from the glass. Here only the floor mirrors
      // them. Inside a bar their reflection on its cut end looks like a smudge.
      if (mirrored && crosses > 0.0 && crosses < path) {
        vec3 met = at + dir * crosses;
        float shown = 1.0 - smoothstep(-0.25, 0.25, met.x - mix(-uHalf.x - 0.3, uHalf.x + 0.3, state.y));
        vec3 ink = words(bar, met, shown, min(4.0, float(turn) * 0.75));
        float solid = max(ink.r, max(ink.g, ink.b));
        color += left * (mix(uSoft, uInk, state.x * 0.62) * ink.r + mix(uInk, tone, (1.0 - state.x) * 0.9) * ink.g + uGap * ink.b);
        left *= 1.0 - solid;
      }
      vec3 end = at + dir * path;
      float swept = 1.0 - smoothstep(-0.7, 0.35, end.x - mix(-uHalf.x - 0.7, uHalf.x + 0.7, state.y));
      float rim = exp(-toEdge(end) * 11.0);
      float glass = state.x;
      // Light runs along the bar and collects where it was cut.
      vec3 glow = (mix(tone, uPale, 0.22) * rim * 0.15 + tone * (path * 0.016 + 0.012)) * swept * glass * (1.0 + state.z * 0.8) * uDark;
      color += left * glow;
      vec3 deep = exp(-taken(tone) * (path * 0.135 + rim * 0.85) * swept * (1.0 + state.z * 0.4));
      left *= mix(vec3(1.0), mix(deep, exp(-(1.0 - tone) * path * 0.42 * swept) * 0.985, uDark), glass);
      color += left * tone * (0.02 + state.z * 0.03) * (1.0 - glass) * state.w * uDark;

      vec3 wall = surface(end);
      vec3 out_ = refract(dir, -wall, 1.46);
      from = end + uMiddle[bar];
      if (glass > 0.5 && dot(out_, out_) < 0.5) {
        dir = reflect(dir, -wall);
        from -= wall * 0.002;
        continue;
      }
      float line = 1.0 - smoothstep(uPixel * 0.7, uPixel * 1.9, toEdge(end));
      float dash = step(fract((end.x + end.z + end.y) * 3.2), 0.56);
      float drawn = line * mix(dash * uFar, 0.2, glass) * state.w;
      drawn *= mix(mix(0.35, 1.5, glass), 1.0, uDark);
      color += left * mix(mix(vivid(tone), tone * 0.7, glass), mix(tone, uPale, glass * 0.4), uDark) * drawn;
      left *= 1.0 - drawn;
      dir = normalize(mix(dir, out_, glass));
      from += dir * 0.001;
      bar = -1;
    }
    if (!ended) color += left * uDesk;

    vec2 away = vPlace.xz * vec2(0.13, 0.2);
    float alpha = vPlace.y < uFloor + 0.001 ? smoothstep(1.0, 0.35, length(away)) : 1.0;
    // Too little light for eight bits shows as rings, so it is dithered.
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    gl_FragColor = vec4(color + grain * 0.008, alpha);
  }
`;

/** One bar as the shader sees it. What the parts of `state` and `mark` mean stands beside their uniforms. */
export interface Bar {
  middle: Vector3;
  tone: Vector3;
  state: Vector4;
  mark: Vector4;
  struck: Vector3;
}

export class Glass extends ShaderMaterial {
  readonly bars: Bar[];

  constructor(palette: Palette, shape: Shape, words: Words, light: Vector2, dark: { value: number }, lamp: { value: number }) {
    const bars = Array.from({ length: BARS }, () => ({ middle: new Vector3(), tone: new Vector3(), state: new Vector4(), mark: new Vector4(), struck: new Vector3() }));
    super({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true,
      uniforms: {
        ...studioUniforms(palette, light),
        uMiddle: { value: bars.map((b) => b.middle) }, uTone: { value: bars.map((b) => b.tone) }, uState: { value: bars.map((b) => b.state) },
        uMark: { value: bars.map((b) => b.mark) }, uStruck: { value: bars.map((b) => b.struck) }, uSum: { value: new Vector3() }, uDrift: { value: 0 },
        uHalf: { value: shape.half }, uFloor: { value: 0 }, uPixel: { value: 0.01 }, uShine: { value: 0 },
        uWords: { value: words }, uWordsLod: { value: 0 },
        uDesk: { value: palette.desk }, uInk: { value: palette.ink }, uSoft: { value: palette.softInk }, uGap: { value: palette.gap }, uPool: { value: palette.pool }, uDark: dark, uLamp: lamp, uPale: { value: palette.strip }, uFar: { value: 0.1 },
      },
    });
    this.bars = bars;
  }
}

const ROW = 160;
/** The size of the smallest letters, as a part of the full size. A longer line ends early instead. A large stage can go lower. */
const SMALLEST = 0.68;

/** What is engraved in each bar. Its name is drawn in red, the client's words in green and the gap in blue, so the glass can tell them apart. */
export class Words extends CanvasTexture {
  /** Pixels for one unit of the scene. */
  readonly perUnit: number;
  private readonly pen: CanvasRenderingContext2D;

  constructor(private readonly shape: Shape, private readonly fonts: { client: string; ui: string }, private readonly smallest = SMALLEST) {
    const canvas = document.createElement("canvas");
    const perUnit = ROW / (shape.half.y * 2);
    canvas.width = Math.round(shape.half.x * 2 * perUnit);
    canvas.height = ROW * BARS;
    super(canvas);
    this.minFilter = LinearMipmapLinearFilter;
    this.anisotropy = 8;
    this.perUnit = perUnit;
    this.pen = canvas.getContext("2d")!;
  }

  /** Where the client's words start in a bar, how high their line stands and how large they are, in units of the scene. */
  get start() {
    const { line, half } = this.shape;
    return { x: line.x / this.perUnit - half.x, y: half.y - line.y / this.perUnit, size: line.size / this.perUnit };
  }

  private across(text: string, size: number) {
    this.pen.font = `400 ${size}px ${this.fonts.client}`;
    return this.pen.measureText(text).width;
  }

  /** What is left of a line that has to go into one bar, and how large it can stand there. */
  private fit(line: string) {
    const { line: { x, size: full }, name } = this.shape;
    const room = this.pen.canvas.width - x - name.x;
    const shown = shorten(line, (part) => this.across(part, full) * this.smallest <= room);
    return { shown, size: Math.min(full, (full * room) / this.across(shown, full)) };
  }

  /** Where a phrase stands once its line is engraved: its left end, the middle of its letters and their size. Null if it is not in there. */
  placeOf(line: string, phrase: string): { x: number; size: number } | null {
    const { shown, size } = this.fit(line);
    const from = partStart(shown, phrase, (text) => this.across(text, size));
    return from === null ? null : { x: this.start.x + from / this.perUnit, size: size / this.perUnit };
  }

  write(bar: number, name: string, line: string | null, gap: string) {
    const { pen, fonts, shape } = this;
    const { width } = pen.canvas;
    const top = bar * ROW;
    pen.save();
    pen.globalCompositeOperation = "source-over";
    pen.fillStyle = "#000";
    pen.fillRect(0, top, width, ROW);
    pen.globalCompositeOperation = "lighter";
    pen.textBaseline = "alphabetic";
    pen.fillStyle = "#f00";
    pen.font = `600 ${shape.name.size}px ${fonts.ui}`;
    pen.fillText(name, shape.name.x, top + shape.name.y);
    const { x: start, y: middle, size: full } = shape.line;
    pen.fillStyle = "#00f";
    pen.font = `600 ${Math.round(full * 0.66)}px ${fonts.ui}`;
    pen.fillText(gap, start, top + middle + full * 0.23);
    if (line) {
      pen.fillStyle = "#0f0";
      const { shown, size } = this.fit(line);
      pen.font = `400 ${size}px ${fonts.client}`;
      pen.fillText(shown, start, top + middle + size * 0.28);
    }
    pen.restore();
    this.needsUpdate = true;
  }
}
