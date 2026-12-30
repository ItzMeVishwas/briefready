import {
  BoxGeometry, EdgesGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, ShaderMaterial, Vector2, Vector3, Vector4,
} from "three";

export const MAX_CONTACTS = 6;

const VERTEX = /* glsl */ `
  varying vec3 vPlace;
  varying vec3 vNormalView;
  varying vec3 vEye;
  varying float vCut;
  void main() {
    vCut = 1.0 - abs(normal.x);
    vPlace = position;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vEye = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;

/**
 * Thick dark glass. The broad faces reflect two strip lights that slide with the pointer. The cut edges gather
 * the light travelling inside the pane, as real plate glass does. Text leaves a line of light where it touches.
 */
const FRAGMENT = /* glsl */ `
  uniform vec2 uLight;
  uniform float uDepth;
  uniform float uHeight;
  uniform vec4 uContacts[${MAX_CONTACTS}];
  uniform vec3 uTones[${MAX_CONTACTS}];
  varying vec3 vPlace;
  varying vec3 vNormalView;
  varying vec3 vEye;
  varying float vCut;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vNormalView), normalize(vEye))), 2.2);
    float down = vPlace.y / uHeight + 0.5;
    vec3 color = mix(vec3(0.035, 0.06, 0.12), vec3(0.075, 0.125, 0.22), down);
    float sweep = vPlace.z / uDepth * 0.9 + down * 0.55 - 0.3 - uLight.x * 0.45 + uLight.y * 0.12;
    float shine = exp(-sweep * sweep * 30.0) * 0.34 + exp(-(sweep - 0.30) * (sweep - 0.30) * 420.0) * 0.26;
    color += vec3(0.62, 0.80, 0.96) * shine;
    color += vec3(0.22, 0.74, 0.97) * rim * 0.26;
    // Light pools towards the rim of each face, where the pane is about to end.
    float side = 1.0 - abs(vPlace.z) / (uDepth * 0.5);
    float cap = min(down, 1.0 - down) * uHeight;
    color += vec3(0.16, 0.58, 0.82) * (exp(-side * 9.0) * 0.55 + exp(-cap * 3.2) * 0.35);
    float alpha = 0.60 + rim * 0.2 + shine * 0.6 + exp(-side * 9.0) * 0.25;
    if (vCut > 0.5) {
      float run = 0.5 + 0.5 * sin(down * 5.0 + uLight.y * 0.8 + uLight.x * 1.3);
      color = mix(vec3(0.13, 0.50, 0.72), vec3(0.72, 0.92, 1.0), run * run);
      alpha = 0.92;
    }
    for (int i = 0; i < ${MAX_CONTACTS}; i++) {
      float gap = (vPlace.y - uContacts[i].x);
      float line = exp(-gap * gap * 260.0) + 0.22 * exp(-gap * gap * 9.0);
      float reach = exp(-abs(vPlace.z) / uDepth * 3.2);
      float lit = line * reach * uContacts[i].y;
      color = mix(color, uTones[i], clamp(lit, 0.0, 0.85));
      alpha = max(alpha, lit * 0.9);
    }
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.96));
  }
`;

interface SlabSize {
  width: number;
  height: number;
  depth: number;
}

/**
 * One slab, cut in two along the plane the text travels in. The back half is drawn before the text
 * and the front half after it, so words really do pass through the middle of the glass.
 */
export class Slab extends Group {
  readonly contacts = Array.from({ length: MAX_CONTACTS }, () => new Vector4());
  readonly tones = Array.from({ length: MAX_CONTACTS }, () => new Vector3(0.22, 0.74, 0.97));
  readonly light = new Vector2();

  constructor({ width, height, depth }: SlabSize, edge: number) {
    super();
    const glass = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uLight: { value: this.light }, uDepth: { value: depth }, uHeight: { value: height },
        uContacts: { value: this.contacts }, uTones: { value: this.tones },
      },
    });
    for (const [side, order] of [[-1, 0], [1, 20]] as const) {
      const half = new Mesh(new BoxGeometry(width, height, depth / 2).translate(0, 0, (side * depth) / 4), glass);
      half.renderOrder = order;
      this.add(half);
    }
    const box = new BoxGeometry(width, height, depth);
    const edges = new EdgesGeometry(box);
    // The near edges catch the light. The far ones are seen through the glass, so they are faint.
    const place = edges.getAttribute("position");
    const colors = Array.from({ length: place.count }, (_, i) => [0.22, 0.74, 0.97, place.getZ(i) > 0 ? 1 : 0.22]).flat();
    edges.setAttribute("color", new Float32BufferAttribute(colors, 4));
    const outline = new LineSegments(
      edges,
      new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: edge, depthTest: false, depthWrite: false }),
    );
    box.dispose();
    outline.renderOrder = 21;
    this.add(outline);
  }
}
