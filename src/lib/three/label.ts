import { CanvasTexture, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Texture } from "three";

const PX = 96;

/** Colours are written to the screen as they are, so they match the CSS palette exactly. */
export const rgb = (hex: string) =>
  new Vector3(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]));

interface LabelStyle {
  font: string;
  weight?: number;
  /** Height of the line of text, in scene units. */
  size: number;
}

const VERTEX = /* glsl */ `
  uniform float uX;
  uniform float uWidth;
  varying vec2 vUv;
  varying float vAlong;
  void main() {
    vUv = uv;
    vAlong = uX + uv.x * uWidth;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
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
  uniform vec3 uRaw;
  uniform vec3 uClear;
  uniform vec3 uTone;
  varying vec2 vUv;
  varying float vAlong;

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
    color = mix(color, vec3(0.22, 0.74, 0.97) * (0.55 + 0.45 * rays) + 0.18, inside);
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
    vec3 rim = mix(vec3(0.22, 0.74, 0.97), vec3(0.03, 0.32, 0.49), through);
    float wash = max(frame, 0.12) * uRim * (1.0 - alpha);
    color = mix(color, rim, wash / max(wash + alpha, 0.001));
    alpha += wash;

    gl_FragColor = vec4(color, alpha * uOpacity);
    if (gl_FragColor.a < 0.004) discard;
  }
`;

/** Text on a plane that hangs from its left edge. */
export class Label extends Mesh<PlaneGeometry, ShaderMaterial> {
  readonly width: number;

  constructor(text: string, { font, weight = 400, size }: LabelStyle, raw: Vector3, clear: Vector3, tone: Vector3) {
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
      new PlaneGeometry(width, height).translate(width / 2, 0, 0),
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uMap: { value: map }, uX: { value: 0 }, uWidth: { value: width },
          uGateIn: { value: -0.6 }, uGateOut: { value: 0.6 }, uTime: { value: 0 }, uOpacity: { value: 1 },
          uDashes: { value: 0 }, uReject: { value: 0 }, uHeld: { value: 0 }, uUnderline: { value: 0 }, uRim: { value: 0 },
          uRaw: { value: raw }, uClear: { value: clear }, uTone: { value: tone },
        },
      }),
    );
    this.width = width;
  }

  set(name: "uTime" | "uOpacity" | "uDashes" | "uReject" | "uHeld" | "uUnderline" | "uRim" | "uGateIn" | "uGateOut", value: number) {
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
