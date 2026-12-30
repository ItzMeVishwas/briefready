import { CanvasTexture, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector2, type Texture, type Vector3 } from "three";
import { CRISP } from "./crisp";

const PX = 128;
/** Free space at both ends, and how far the line of the letters is below the middle, in letter sizes. */
export const PAD = 0.12;
export const DROP = 1.08 - 1.5 / 2;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpacity;
  uniform float uDashes;
  uniform float uHeld;
  uniform float uRim;
  uniform vec2 uWiped;
  uniform vec3 uInk;
  uniform vec3 uTone;
  uniform vec3 uSky;
  varying vec2 vUv;
  ${CRISP}

  void main() {
    float letter = crisp(uMap, vUv).a;
    // Underlined as it is in the message: a full line for words that can be used, and dashes for vague ones.
    float under = step(0.055, vUv.y) * step(vUv.y, 0.1) * step(0.02, vUv.x) * step(vUv.x, 0.98);
    if (uDashes > 0.0) under *= step(fract(vUv.x * uDashes), 0.6);
    vec3 color = mix(mix(uInk, uTone, uHeld), uTone, under * (1.0 - letter));
    float alpha = max(letter, under);

    // The chosen phrase gets a hairline frame, always one pixel wide, and a faint wash of the same blue.
    vec2 edge = min(vUv, 1.0 - vUv) / fwidth(vUv);
    float frame = 1.0 - smoothstep(1.0, 2.0, min(edge.x, edge.y));
    float wash = max(frame, 0.12) * uRim * (1.0 - alpha);
    color = mix(color, uSky, wash / max(wash + alpha, 0.001));
    alpha += wash;

    // The light that leaves these words engraved in the glass takes this copy away as it passes.
    alpha *= smoothstep(-uWiped.y, uWiped.y, vUv.x - uWiped.x);
    gl_FragColor = vec4(color, alpha * uOpacity);
    if (gl_FragColor.a < 0.004) discard;
  }
`;

/** Words of the client on their way to the glass: text on a plane that hangs from its left edge. */
export class Label extends Mesh<PlaneGeometry, ShaderMaterial> {
  readonly width: number;

  /** `tone` is the colour of its verdict. */
  constructor(text: string, { font, size, dashed }: { font: string; size: number; dashed: boolean }, { ink, tone, sky }: { ink: Vector3; tone: Vector3; sky: Vector3 }) {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d")!;
    const face = `400 ${PX}px ${font}`;
    pen.font = face;
    const pad = PX * PAD;
    canvas.width = Math.ceil(pen.measureText(text).width + pad * 2);
    canvas.height = PX * 1.5;
    pen.font = face; // resizing a canvas clears its state
    pen.fillStyle = "#fff";
    pen.textBaseline = "alphabetic";
    pen.fillText(text, pad, PX * 1.08);

    const map = new CanvasTexture(canvas);
    // The text is drawn large and shown small, so without smaller copies its thin strokes break up.
    map.minFilter = LinearMipmapLinearFilter;
    map.anisotropy = 4;
    const width = (canvas.width / PX) * size;
    super(
      new PlaneGeometry(width, (canvas.height / PX) * size).translate(width / 2, 0, 0),
      new ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, depthTest: false,
        uniforms: {
          uMap: { value: map }, uOpacity: { value: 0 }, uDashes: { value: dashed ? (width / size) * 2.4 : 0 }, uHeld: { value: 0 }, uRim: { value: 0 }, uWiped: { value: new Vector2(-9, 1) },
          uInk: { value: ink }, uTone: { value: tone }, uSky: { value: sky },
        },
      }),
    );
    this.width = width;
    this.renderOrder = 10;
  }

  set(name: "uOpacity" | "uHeld" | "uRim", value: number) {
    this.material.uniforms[name].value = value;
    if (name === "uOpacity") this.visible = value > 0;
  }

  /** Hides everything before a place along the words, given in parts of their width, with a soft edge. */
  wipe(to: number, soft: number) {
    (this.material.uniforms.uWiped.value as Vector2).set(to, soft);
  }

  /** Frees the graphics memory of a label that leaves before its scene does. */
  release() {
    (this.material.uniforms.uMap.value as Texture).dispose();
    this.material.dispose();
    this.geometry.dispose();
  }
}
