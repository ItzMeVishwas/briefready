import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, FrontSide, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, type Texture, type Vector3,
} from "three";

const PX = 96;

interface LabelStyle {
  font: string;
  weight?: number;
  /** Height of the line of text, in scene units. */
  size: number;
  /** Cut into pieces, so it can break. */
  brittle?: boolean;
}

/** Its colour before the glass and after it, the colour of its verdict, and the light inside the glass. */
interface LabelTones {
  raw: Vector3;
  clear: Vector3;
  tone: Vector3;
  sky: Vector3;
}

const VERTEX = /* glsl */ `
  uniform float uX;
  uniform float uWidth;
  uniform float uBreak;
  attribute vec3 aMiddle;
  attribute vec4 aFate;
  attribute vec3 aCorner;
  varying vec2 vUv;
  varying float vAlong;
  varying vec3 vCorner;
  varying float vGone;

  vec3 turn(vec3 place, vec3 axis, float angle) {
    return place * cos(angle) + cross(axis, place) * sin(angle) + axis * dot(axis, place) * (1.0 - cos(angle));
  }
  void main() {
    vUv = uv;
    vAlong = uX + uv.x * uWidth;
    vCorner = aCorner;
    vGone = 0.0;
    vec3 place = position;
    if (uBreak > 0.0) {
      // The crack starts at the end that hit the glass and runs back through the word.
      float since = max(0.0, uBreak * 1.45 - (1.0 - aMiddle.z) * 0.45);
      vec3 axis = normalize(aFate.xyz - 0.5 + vec3(0.001));
      float burst = 1.0 - exp(-since * 5.0);
      place = turn(position - vec3(aMiddle.xy, 0.0), axis, since * (3.0 + aFate.w * 7.0));
      place += vec3(aMiddle.xy, 0.0);
      place += vec3(-(0.35 + aFate.x * 1.5), (aFate.y - 0.42) * 1.7, (aFate.z - 0.3) * 2.6) * burst;
      place.y -= since * since * (1.9 + aFate.w);
      vGone = smoothstep(0.45, 1.1, since);
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(place, 1.0);
  }
`;

/**
 * Draws a phrase differently on each side of the gate, letter by letter. Left of the glass it is
 * loose, dim text, or lit in its verdict's colour when it is held there. Inside the glass it bends and splits. Right of it, it is sharp and underlined
 * in the colour of its verdict.
 */
const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uGateIn;
  uniform float uGateOut;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uDashes;
  uniform float uReject;
  uniform float uHeld;
  uniform float uUnderline;
  uniform float uRim;
  uniform float uBreak;
  uniform vec3 uRaw;
  uniform vec3 uClear;
  uniform vec3 uTone;
  uniform vec3 uSky;
  varying vec2 vUv;
  varying float vAlong;
  varying vec3 vCorner;
  varying float vGone;

  float ink(vec2 uv) {
    // Sampled before the bounds check: a skipped sample makes the GPU pick the wrong size at the edge.
    float alpha = texture2D(uMap, uv).a;
    return uv.x < 0.0 || uv.x > 1.0 ? 0.0 : alpha;
  }
  void main() {
    float inside = smoothstep(uGateIn, uGateIn + 0.18, vAlong) * (1.0 - smoothstep(uGateOut - 0.18, uGateOut, vAlong));
    float through = smoothstep(uGateOut - 0.12, uGateOut + 0.05, vAlong);
    float bend = inside * (0.012 * sin(vUv.y * 26.0 + uTime * 2.2) + 0.018);
    float split = inside * 0.012;
    vec3 rays = vec3(ink(vUv + vec2(bend - split, 0.0)), ink(vUv + vec2(bend, 0.0)), ink(vUv + vec2(bend + split, 0.0)));
    float letter = max(rays.r, max(rays.g, rays.b));

    vec3 color = mix(uRaw, uClear, through);
    color = mix(color, mix(uRaw, uSky, 0.35 + 0.65 * rays), inside);
    color = mix(color, uTone, uHeld);
    float alpha = letter * mix(0.94, 1.0, max(max(uHeld, uReject), max(through, inside)));

    float under = step(0.055, vUv.y) * step(vUv.y, 0.1) * step(0.02, vUv.x) * step(vUv.x, 0.98) * max(through, uHeld) * uUnderline * (1.0 - uReject);
    if (uDashes > 0.0) under *= step(fract(vUv.x * uDashes), 0.6);
    color = mix(color, uTone, under * (1.0 - letter));
    alpha = max(alpha, under);

    float struck = step(0.47, vUv.y) * step(vUv.y, 0.51) * step(vUv.x, uReject * 1.05);
    color = mix(color, uTone, max(uReject, struck));
    alpha = max(alpha, struck * uReject);

    // The chosen phrase gets a hairline frame, always one pixel wide, and a faint wash of the same blue.
    vec2 edge = min(vUv, 1.0 - vUv) / fwidth(vUv);
    float frame = 1.0 - smoothstep(1.0, 2.0, min(edge.x, edge.y));
    float wash = max(frame, 0.12) * uRim * (1.0 - alpha);
    color = mix(color, uSky, wash / max(wash + alpha, 0.001));
    alpha += wash;

    // A broken claim is seen to have been glass: each piece has a pale face and a bright cut edge.
    if (uBreak > 0.0) {
      float cut = 1.0 - smoothstep(0.0, 1.6, min(vCorner.x, min(vCorner.y, vCorner.z)) / max(fwidth(vCorner.x), 0.0001));
      float early = smoothstep(0.0, 0.08, uBreak);
      color = mix(color, uTone, 1.0 - letter);
      alpha = max(alpha, max(0.24, cut * 0.9) * early) * (1.0 - vGone);
    }

    gl_FragColor = vec4(color, alpha * uOpacity);
    if (gl_FragColor.a < 0.004) discard;
  }
`;

/** A fixed scatter, so a claim breaks the same way every time. */
const chance = (i: number) => {
  const n = Math.sin(i * 91.7 + 47.3) * 43758.5453;
  return n - Math.floor(n);
};

/** The same plane cut into uneven triangles. Each corner knows the middle of its piece and how that piece will fly. */
function shards(width: number, height: number): BufferGeometry {
  const rows = 2;
  const columns = Math.max(6, Math.round((width / height) * rows * 0.8));
  const corner = (c: number, r: number) => {
    const inner = (at: number, last: number, i: number) => (at === 0 || at === last ? 0 : (chance(i) - 0.5) * 0.72);
    return [(c + inner(c, columns, c * 31 + r)) / columns, (r + inner(r, rows, c * 17 + r * 53 + 7)) / rows];
  };
  const place: number[] = [], uv: number[] = [], middle: number[] = [], fate: number[] = [], corners: number[] = [];
  let piece = 0;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const [a, b, d, e] = [corner(c, r), corner(c + 1, r), corner(c + 1, r + 1), corner(c, r + 1)];
      for (const three of chance(c * 7 + r) > 0.5 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]]) {
        const [mx, my] = [0, 1].map((k) => (three[0][k] + three[1][k] + three[2][k]) / 3);
        const how = [1, 2, 3, 4].map((k) => chance(piece * 4 + k));
        three.forEach(([u, v], k) => {
          place.push(u * width, (v - 0.5) * height, 0);
          uv.push(u, v);
          middle.push(mx * width, (my - 0.5) * height, mx);
          fate.push(...how);
          corners.push(...[0, 1, 2].map((n) => (n === k ? 1 : 0)));
        });
        piece++;
      }
    }
  }
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [["position", place, 3], ["uv", uv, 2], ["aMiddle", middle, 3], ["aFate", fate, 4], ["aCorner", corners, 3]] as const) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  }
  return geometry;
}

/** Text on a plane that hangs from its left edge. */
export class Label extends Mesh<BufferGeometry, ShaderMaterial> {
  readonly width: number;

  constructor(text: string, { font, weight = 400, size, brittle = false }: LabelStyle, { raw, clear, tone, sky }: LabelTones) {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d")!;
    const face = `${weight} ${PX}px ${font}`;
    pen.font = face;
    const pad = PX * 0.12;
    canvas.width = Math.ceil(pen.measureText(text).width + pad * 2);
    canvas.height = Math.ceil(PX * 1.5);
    pen.font = face; // resizing a canvas clears its state
    pen.fillStyle = "#fff";
    pen.textBaseline = "alphabetic";
    pen.fillText(text, pad, PX * 1.08);

    const map = new CanvasTexture(canvas);
    // The text is drawn large and shown small, so without smaller copies its thin strokes break up.
    map.minFilter = LinearMipmapLinearFilter;
    map.anisotropy = 4;
    const width = (canvas.width / PX) * size;
    const height = (canvas.height / PX) * size;
    super(
      brittle ? shards(width, height) : new PlaneGeometry(width, height).translate(width / 2, 0, 0),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        side: brittle ? DoubleSide : FrontSide,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uMap: { value: map }, uX: { value: 0 }, uWidth: { value: width },
          uGateIn: { value: -0.6 }, uGateOut: { value: 0.6 }, uTime: { value: 0 }, uOpacity: { value: 1 },
          uDashes: { value: 0 }, uReject: { value: 0 }, uHeld: { value: 0 }, uUnderline: { value: 0 }, uRim: { value: 0 }, uBreak: { value: 0 },
          uRaw: { value: raw }, uClear: { value: clear }, uTone: { value: tone }, uSky: { value: sky },
        },
      }),
    );
    this.width = width;
  }

  set(name: "uTime" | "uOpacity" | "uDashes" | "uReject" | "uHeld" | "uUnderline" | "uRim" | "uBreak" | "uGateIn" | "uGateOut", value: number) {
    this.material.uniforms[name].value = value;
  }

  get opacity(): number {
    return this.material.uniforms.uOpacity.value as number;
  }

  /** Frees the graphics memory of a label that leaves before its scene does. */
  release() {
    (this.material.uniforms.uMap.value as Texture).dispose();
    this.material.dispose();
    this.geometry.dispose();
  }

  /** Moves the text, and tells the shader where along the gate's axis it now is. */
  place(x: number, y: number, z: number) {
    this.position.set(x, y, z);
    this.material.uniforms.uX.value = x;
    this.material.uniforms.uWidth.value = this.width * this.scale.x;
  }
}
