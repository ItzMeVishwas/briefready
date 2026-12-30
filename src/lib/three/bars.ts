import { CanvasTexture, LinearMipmapLinearFilter, ShaderMaterial, Vector2, Vector3 } from "three";
import type { Palette } from "./palette";
import { STUDIO, studioUniforms } from "./studio";
import { inTwo } from "./words";

export const BARS = 7;
/** Half of a bar's width, height and depth. */
export const HALF = new Vector3(3.25, 0.29, 1.15);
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
  /** x: how much of it is glass. y: how far light has come from its left end. z: how brightly its edges are lit. */
  uniform vec3 uState[${BARS}];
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
    return studio(dir) + uKey * lamp(at, vec2(0.12, 0.42), vec2(0.62, 0.13), 0.2) * uLamp;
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
    return vec3(ink.r, said * shown, ink.b * (1.0 - shown));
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
          vec2 pool = from.xz * vec2(0.24, 0.42);
          float lit = exp(-dot(pool, pool));
          vec2 under = max(abs(from.xz) - uHalf.xz * 0.9, 0.0);
          float beneath = exp(-dot(under, under) * 5.0) * uShine;
          // Light through glass brightens a dark floor, and tints a pale one.
          vec3 dim = uDesk + uPool * lit * uShine * 0.45 + uTone[0] * beneath * uShine * 0.16;
          vec3 pale = uDesk * mix(vec3(1.0), mix(uTone[0], vec3(1.0), 0.72), beneath * 0.55 + lit * uShine * 0.1);
          color += left * mix(pale, dim, uDark);
          // What the floor gives back is fainter the straighter one looks at it, and fades towards its far end.
          left *= mix(0.2, 0.7, pow(1.0 + dir.y, 3.0)) * lit;
          dir.y = -dir.y;
          from.y += 0.001;
          mirrored = true;
          continue;
        }
        if (next < 0) {
          vec3 beyond = mix(uDesk, studio(dir), 0.13);
          color += left * (mirrored ? beyond * uDark : beyond);
          ended = true;
          break;
        }
        from += dir * far;
        if (mirrored) left *= exp(-(from.y - uFloor) * 0.5);
        bar = next;
        vec3 at = from - uMiddle[bar];
        vec3 state = uState[bar];
        vec3 normal = surface(at);
        float facing = clamp(-dot(normal, dir), 0.0, 1.0);
        float shine = (0.05 + 0.95 * pow(1.0 - facing, 5.0)) * state.x;
        color += left * shine * room(reflect(dir, normal));
        // The cut edge: a fine line, dashed while the bar is open.
        float line = 1.0 - smoothstep(uPixel * 0.7, uPixel * 1.9, toEdge(at));
        float dash = step(fract((at.x + at.z + at.y) * 3.2), 0.56);
        float drawn = line * mix(dash * mix(0.5, 0.95, state.z), 0.62, state.x);
        color += left * mix(uTone[bar], uPale, state.x * 0.55) * drawn;
        left *= (1.0 - shine) * (1.0 - drawn);
        dir = normalize(mix(dir, refract(dir, normal, 1.0 / 1.46), state.x));
        continue;
      }

      vec3 at = from - uMiddle[bar];
      vec3 state = uState[bar];
      vec3 tone = uTone[bar];
      vec3 reach = (sign(dir) * uHalf - at) / (dir + sign(dir) * 1e-5);
      float path = max(0.0, min(reach.x, min(reach.y, reach.z)));
      // The words stand in one plane just behind the front face.
      float crosses = (uHalf.z - ${DEEP.toFixed(3)} - at.z) / dir.z;
      if (crosses > 0.0 && crosses < path) {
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
      vec3 glow = (mix(tone, uPale, 0.22) * rim * 0.24 + tone * (path * 0.016 + 0.012)) * swept * glass * (1.0 + state.z * 0.8) * mix(0.35, 1.0, uDark);
      color += left * glow;
      left *= mix(vec3(1.0), exp(-(1.0 - tone) * path * mix(0.13, 0.42, uDark) * swept) * 0.985, glass);
      color += left * tone * (0.02 + state.z * 0.03) * (1.0 - glass);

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
      float drawn = line * mix(dash * 0.22, 0.2, glass);
      color += left * mix(tone, uPale, glass * 0.4) * drawn;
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

export interface Bar {
  middle: Vector3;
  tone: Vector3;
  /** x: how much of it is glass. y: how far light has come from its left end. z: how brightly its edges are lit. */
  state: Vector3;
}

export class Glass extends ShaderMaterial {
  readonly bars: Bar[];

  constructor(palette: Palette, words: Words, light: Vector2, dark: { value: number }, lamp: { value: number }) {
    const bars = Array.from({ length: BARS }, () => ({ middle: new Vector3(), tone: new Vector3(), state: new Vector3() }));
    super({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true,
      uniforms: {
        ...studioUniforms(palette, light),
        uMiddle: { value: bars.map((b) => b.middle) }, uTone: { value: bars.map((b) => b.tone) }, uState: { value: bars.map((b) => b.state) },
        uHalf: { value: HALF }, uFloor: { value: 0 }, uPixel: { value: 0.01 }, uShine: { value: 0 },
        uWords: { value: words }, uWordsLod: { value: 0 },
        uDesk: { value: palette.desk }, uInk: { value: palette.ink }, uSoft: { value: palette.softInk }, uGap: { value: palette.gap }, uPool: { value: palette.pool }, uDark: dark, uLamp: lamp, uPale: { value: palette.strip },
      },
    });
    this.bars = bars;
  }
}

const ROW = 160;
const PER_UNIT = ROW / (HALF.y * 2);

/** What is engraved in each bar. Its name is drawn in red, the client's words in green and the gap in blue, so the glass can tell them apart. */
export class Words extends CanvasTexture {
  readonly perUnit = PER_UNIT;
  private readonly pen: CanvasRenderingContext2D;

  constructor(private readonly fonts: { client: string; ui: string }) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(HALF.x * 2 * PER_UNIT);
    canvas.height = ROW * BARS;
    super(canvas);
    this.minFilter = LinearMipmapLinearFilter;
    this.anisotropy = 8;
    this.pen = canvas.getContext("2d")!;
  }

  write(bar: number, name: string, line: string | null, gap: string) {
    const { pen, fonts } = this;
    const { width } = pen.canvas;
    const top = bar * ROW;
    pen.save();
    pen.globalCompositeOperation = "source-over";
    pen.fillStyle = "#000";
    pen.fillRect(0, top, width, ROW);
    pen.globalCompositeOperation = "lighter";
    pen.textBaseline = "alphabetic";
    pen.fillStyle = "#f00";
    pen.font = `500 44px ${fonts.ui}`;
    pen.fillText(name, 62, top + 96);
    const start = 540;
    const room = width - start - 62;
    pen.fillStyle = "#00f";
    pen.font = `500 56px ${fonts.ui}`;
    pen.fillText(gap, start, top + 99);
    if (line) {
      pen.fillStyle = "#0f0";
      const wide = (size: number) => (text: string) => {
        pen.font = `400 ${size}px ${fonts.client}`;
        return pen.measureText(text).width;
      };
      // One row if it fits in letters that are still easy to read, and otherwise two.
      const alone = Math.min(84, (84 * room) / wide(84)(line));
      const rows = alone < 62 ? inTwo(line, wide(84)) : [line];
      const size = rows.length === 1 ? alone : Math.min(52, (84 * room) / Math.max(...rows.map(wide(84))));
      pen.font = `400 ${size}px ${fonts.client}`;
      rows.forEach((row, i) => pen.fillText(row, start, top + 80 + size * (0.28 + (i - (rows.length - 1) / 2) * 1.06)));
    }
    pen.restore();
    this.needsUpdate = true;
  }
}
