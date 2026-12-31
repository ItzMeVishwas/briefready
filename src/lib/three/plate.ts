import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, LinearMipmapLinearFilter, Mesh, ShaderMaterial, Vector2, type Texture,
} from "three";
import { CRISP } from "./crisp";
import { chance, fracture } from "./fracture";
import type { Palette } from "./palette";
import { STUDIO, studioUniforms } from "./studio";

const PX = 72;
/** How thick the pane is. */
const THICK = 0.075;

const VERTEX = /* glsl */ `
  uniform float uBreak;
  uniform vec2 uHit;
  /** The middle of the piece this corner belongs to, and how late the crack gets there. */
  attribute vec3 aMiddle;
  attribute vec4 aFate;
  /** 0 in the middle of a face and 1 at its rim. A cut side is 2 where the pane ends, and 3 where it broke. */
  attribute float aRim;
  varying vec2 vUv;
  varying vec3 vNormal_;
  varying vec3 vPlace;
  varying float vRim;
  varying float vCracked;
  varying float vGone;
  varying float vFront;

  vec3 turn(vec3 place, vec3 axis, float angle) {
    return place * cos(angle) + cross(axis, place) * sin(angle) + axis * dot(axis, place) * (1.0 - cos(angle));
  }
  void main() {
    vUv = uv;
    vRim = aRim;
    vFront = step(0.5, normal.z);
    vCracked = smoothstep(0.0, 0.03, uBreak * 0.5 - aMiddle.z * 0.05);
    float since = max(0.0, uBreak * 1.15 - 0.13 - aMiddle.z * 0.1);
    vec3 axis = normalize(aFate.xyz - 0.5 + vec3(0.001));
    float angle = since * (2.2 + aFate.w * 6.5);
    float burst = 1.0 - exp(-since * 4.5);
    vec3 middle = vec3(aMiddle.xy, ${(-THICK / 2).toFixed(4)});
    // Broken pieces do not quite touch, which is what makes a crack catch the light.
    vec3 place = turn((position - middle) * (1.0 - vCracked * 0.025), axis, angle) + middle;
    // Away from the blow, and back at whoever threw it.
    place += vec3((aMiddle.xy - uHit) * (0.45 + aFate.x) * burst, (0.5 + aFate.z * 2.4) * burst);
    place.y -= since * since * (3.4 + aFate.w * 1.8);
    vGone = smoothstep(0.66, 1.0, uBreak);
    vec4 world = modelMatrix * vec4(place, 1.0);
    vPlace = world.xyz;
    vNormal_ = normalize(mat3(modelMatrix) * turn(normal, axis, angle));
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uReject;
  uniform float uBreak;
  uniform float uDark;
  uniform vec3 uDesk;
  uniform vec3 uInk;
  uniform vec3 uTone;
  uniform vec3 uPale;
  varying vec2 vUv;
  varying vec3 vNormal_;
  varying vec3 vPlace;
  varying float vRim;
  varying float vCracked;
  varying float vGone;
  varying float vFront;
  ${STUDIO}
  ${CRISP}

  void main() {
    // The sides of a crack are only there once it has opened.
    if (vRim > 2.5 && vCracked < 0.5) discard;
    vec3 dir = normalize(vPlace - cameraPosition);
    vec3 n = normalize(vNormal_);
    n *= -sign(dot(n, dir) + 1e-5);
    float shine = 0.05 + 0.95 * pow(1.0 - abs(dot(n, dir)), 4.0);
    vec3 mirror = studio(reflect(dir, n));
    vec3 tone = mix(uPale, uTone, uReject);

    vec2 ink = crisp(uMap, vUv).rg;
    bool side = vRim > 1.5;
    float struck = ink.r * step(vUv.x, uReject * 1.05) * uReject;
    // They stand on the front only, or the back would show them a second time.
    float words = max(ink.g, struck) * vFront;

    // One pixel of light along the rim of the pane, and along every crack.
    vec2 away = min(vUv, 1.0 - vUv) / fwidth(vUv);
    float edge = side ? 0.0 : 1.0 - smoothstep(0.8, 2.0, min(away.x, away.y));
    float crack = side ? 0.0 : (1.0 - smoothstep(0.0, 1.8, (1.0 - vRim) / max(fwidth(vRim), 1e-4))) * vCracked;

    float body = side ? 0.5 : mix(0.5 + 0.3 * vFront, 0.5, vCracked);
    // On a pale page the pane is white and clear, and a broken side shows its own colour, not that of the room.
    vec3 lively = min(tone * 1.4, vec3(1.0));
    vec3 face = mix(mix(vec3(1.0), lively, 0.07 + 0.13 * uReject), mix(uDesk, tone, 0.2 + 0.08 * uReject), uDark);
    vec3 color = (side ? mix(mix(lively, vec3(1.0), 0.3), mix(tone, uPale, 0.45), uDark) : face) * body;
    color += mirror * shine * mix(0.3, 1.0, uDark);
    float alpha = min(1.0, body + shine * 0.5);
    float line = max(edge * 0.75, crack * 0.9);
    color = mix(color, mix(lively, mix(tone, uPale, 0.35), uDark), line);
    alpha = max(alpha, line);
    color = mix(color, mix(uInk, tone, uReject), words);
    alpha = max(alpha, words);
    float shown = uOpacity * (1.0 - vGone);
    if (shown < 0.004) discard;
    gl_FragColor = vec4(color, alpha) * shown;
  }
`;

/** The pane in its pieces. Every corner knows the middle of its piece, how that piece will fly, and which cut it lies on. */
function pieces(width: number, height: number, hit: Vector2): BufferGeometry {
  const place: number[] = [], normal: number[] = [], uv: number[] = [], middle: number[] = [], fate: number[] = [], rim: number[] = [];
  const bottom = height / 2;
  const ends = ([ax, ay]: [number, number], [bx, by]: [number, number]) =>
    [[ax, bx, 0], [ax, bx, width], [ay, by, 0], [ay, by, height]].some(([a, b, end]) => Math.abs(a - end) < 1e-6 && Math.abs(b - end) < 1e-6);
  const cut = fracture(width, height, [hit.x, hit.y + bottom]);
  // The fronts come last, so nothing of the pane is drawn over the words on it.
  for (const front of [false, true]) cut.forEach((piece, index) => {
    const [mx, my] = [0, 1].map((k) => piece.reduce((sum, p) => sum + p[k], 0) / piece.length);
    const how = [1, 2, 3, 4].map((k) => chance(index * 4 + k));
    const late = Math.hypot(mx - hit.x, my - bottom - hit.y);
    const add = (x: number, y: number, z: number, facing: number[], at: number) => {
      place.push(x, y - bottom, z);
      normal.push(...facing);
      uv.push(x / width, y / height);
      middle.push(mx, my - bottom, late);
      fate.push(...how);
      rim.push(at);
    };
    piece.forEach((a, i) => {
      const b = piece[(i + 1) % piece.length];
      const [z, faces] = front ? [0, 1] : [-THICK, -1];
      add(mx, my, z, [0, 0, faces], 0);
      add(...a, z, [0, 0, faces], 1);
      add(...b, z, [0, 0, faces], 1);
      if (front) return;
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const out = [(b[1] - a[1]) / long, (a[0] - b[0]) / long, 0];
      const side = ends(a, b) ? 2 : 3;
      for (const [[x, y], depth] of [[a, 0], [b, 0], [b, -THICK], [a, 0], [b, -THICK], [a, -THICK]] as Array<[[number, number], number]>) add(x, y, depth, out, side);
    });
  });
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [["position", place, 3], ["normal", normal, 3], ["uv", uv, 2], ["aMiddle", middle, 3], ["aFate", fate, 4], ["aRim", rim, 1]] as const) {
    geometry.setAttribute(name, new Float32BufferAttribute(values, size));
  }
  return geometry;
}

/** A guess the client never wrote: words on a pane of thin glass that hangs from its left edge. It is struck out, cracks and falls. */
export class Plate extends Mesh<BufferGeometry, ShaderMaterial> {
  readonly width: number;

  constructor(rows: string[], { font, size }: { font: string; size: number }, palette: Palette, light: Vector2, dark: { value: number }) {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d")!;
    const face = `500 ${PX}px ${font}`;
    pen.font = face;
    const wide = rows.map((row) => pen.measureText(row).width);
    const [side, top, line] = [PX * 0.5, PX * 0.42, PX * 1.22];
    canvas.width = Math.ceil(Math.max(...wide) + side * 2);
    canvas.height = Math.ceil(rows.length * line + top * 2 - PX * 0.22);
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.font = face; // resizing a canvas clears its state
    pen.textBaseline = "alphabetic";
    // The words are drawn in green and the lines through them in red, so the pane can tell them apart.
    pen.globalCompositeOperation = "lighter";
    rows.forEach((row, i) => {
      const base = top + i * line + PX * 0.76;
      pen.fillStyle = "#0f0";
      pen.fillText(row, side, base);
      pen.fillStyle = "#f00";
      pen.fillRect(side - PX * 0.08, base - PX * 0.29, wide[i] + PX * 0.16, PX * 0.055);
    });
    const map = new CanvasTexture(canvas);
    map.minFilter = LinearMipmapLinearFilter;
    map.anisotropy = 4;
    const width = (canvas.width / PX) * size;
    const height = (canvas.height / PX) * size;
    const hit = new Vector2(width * 0.5, 0);
    super(
      pieces(width, height, hit),
      new ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT,
        transparent: true, premultipliedAlpha: true, side: DoubleSide, depthWrite: false, depthTest: false,
        uniforms: {
          ...studioUniforms(palette, light),
          uMap: { value: map }, uHit: { value: hit }, uOpacity: { value: 0 }, uReject: { value: 0 }, uBreak: { value: 0 }, uDark: dark,
          uDesk: { value: palette.desk }, uInk: { value: palette.ink }, uTone: { value: palette.invented }, uPale: { value: palette.strip },
        },
      }),
    );
    this.width = width;
    this.renderOrder = 12;
    // The pieces fly out of the box that the whole pane needs.
    this.frustumCulled = false;
  }

  set(name: "uOpacity" | "uReject" | "uBreak", value: number) {
    this.material.uniforms[name].value = value;
    if (name === "uOpacity") this.visible = value > 0;
  }

  /** Frees the graphics memory of a pane that leaves before its scene does. */
  release() {
    (this.material.uniforms.uMap.value as Texture).dispose();
    this.material.dispose();
    this.geometry.dispose();
  }
}
