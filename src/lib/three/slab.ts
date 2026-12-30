import {
  BoxGeometry, EdgesGeometry, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments, Mesh, ShaderMaterial, Vector2, Vector3, Vector4,
  type Texture,
} from "three";
import type { Palette } from "./palette";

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
 * Plate glass. The front half bends what is behind it: it reads a picture of the scene without the glass and shifts
 * it along the surface, a little further for blue than for red, and most of all near the rim. The broad faces reflect
 * two strip lights that slide with the pointer, the cut edges gather the light travelling inside the pane, and text
 * leaves a line of light where it touches.
 */
const FRAGMENT = /* glsl */ `
  uniform vec2 uLight;
  uniform float uDepth;
  uniform float uHeight;
  uniform float uFront;
  uniform sampler2D uBehind;
  uniform vec2 uScreen;
  uniform vec3 uDesk;
  uniform vec3 uLow;
  uniform vec3 uHigh;
  uniform vec3 uShine;
  uniform vec3 uRim;
  uniform vec3 uPool;
  uniform vec3 uEdgeLow;
  uniform vec3 uEdgeHigh;
  uniform vec4 uContacts[${MAX_CONTACTS}];
  uniform vec3 uTones[${MAX_CONTACTS}];
  varying vec3 vPlace;
  varying vec3 vNormalView;
  varying vec3 vEye;
  varying float vCut;

  void main() {
    vec3 normal = normalize(vNormalView);
    float facing = abs(dot(normal, normalize(vEye)));
    float rim = pow(1.0 - facing, 2.2);
    float down = vPlace.y / uHeight + 0.5;
    float side = 1.0 - abs(vPlace.z) / (uDepth * 0.5);
    float cap = min(down, 1.0 - down) * uHeight;
    float lens = exp(-side * 7.0) + exp(-cap * 5.0);

    float sweep = vPlace.z / uDepth * 0.9 + down * 0.55 - 0.3 - uLight.x * 0.45 + uLight.y * 0.12;
    float shine = exp(-sweep * sweep * 30.0) * 0.30 + exp(-(sweep - 0.30) * (sweep - 0.30) * 420.0) * 0.34;
    float pool = clamp(exp(-side * 9.0) * 0.5 + exp(-cap * 3.2) * 0.32, 0.0, 1.0);

    vec3 body = mix(uLow, uHigh, down);
    float alpha = 0.55 + rim * 0.2;
    if (uFront > 0.5) {
      vec2 at = gl_FragCoord.xy / uScreen;
      vec2 bend = vec2(0.010 + 0.016 * lens, 0.004 * lens * sign(0.5 - down));
      vec4 red = texture2D(uBehind, at + bend * 0.72);
      vec4 green = texture2D(uBehind, at + bend);
      vec4 blue = texture2D(uBehind, at + bend * 1.32);
      vec3 seen = vec3(
        red.r + uDesk.r * (1.0 - red.a),
        green.g + uDesk.g * (1.0 - green.a),
        blue.b + uDesk.b * (1.0 - blue.a)
      );
      body = mix(seen, body, 0.34 + rim * 0.22);
      alpha = 0.97;
    }
    vec3 color = mix(body, uRim, rim * 0.16);
    color = mix(color, uPool, pool);
    color = mix(color, uShine, shine);

    if (vCut > 0.5) {
      float run = 0.5 + 0.5 * sin(down * 5.0 + uLight.y * 0.8 + uLight.x * 1.3);
      color = mix(uEdgeLow, uEdgeHigh, run * run);
      alpha = 0.95;
    }
    for (int i = 0; i < ${MAX_CONTACTS}; i++) {
      float gap = (vPlace.y - uContacts[i].x);
      float line = exp(-gap * gap * 260.0) + 0.22 * exp(-gap * gap * 9.0);
      float reach = exp(-abs(vPlace.z) / uDepth * 3.2);
      float lit = line * reach * uContacts[i].y;
      color = mix(color, uTones[i], clamp(lit, 0.0, 0.85));
      alpha = max(alpha, lit * 0.9);
    }
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.97));
  }
`;

interface SlabSize {
  width: number;
  height: number;
  depth: number;
}

/** What every slab in a scene shares: the picture behind the glass, and its size in pixels. */
export interface Behind {
  picture: { value: Texture | null };
  screen: Vector2;
}

/**
 * One slab, cut in two along the plane the text travels in. The back half is drawn before the text
 * and the front half after it, so words really do pass through the middle of the glass.
 */
export class Slab extends Group {
  readonly contacts = Array.from({ length: MAX_CONTACTS }, () => new Vector4());
  readonly tones = Array.from({ length: MAX_CONTACTS }, () => new Vector3());
  readonly light = new Vector2();
  readonly outline: LineSegments<EdgesGeometry, LineBasicMaterial>;

  constructor({ width, height, depth }: SlabSize, edge: number, palette: Palette, behind: Behind) {
    super();
    const glass = (front: boolean) =>
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          uLight: { value: this.light }, uDepth: { value: depth }, uHeight: { value: height }, uFront: { value: front ? 1 : 0 },
          uBehind: behind.picture, uScreen: { value: behind.screen }, uDesk: { value: palette.desk },
          uLow: { value: palette.glassLow }, uHigh: { value: palette.glassHigh }, uShine: { value: palette.shine }, uRim: { value: palette.rim },
          uPool: { value: palette.pool }, uEdgeLow: { value: palette.edgeLow }, uEdgeHigh: { value: palette.edgeHigh },
          uContacts: { value: this.contacts }, uTones: { value: this.tones },
        },
      });
    for (const [side, order] of [[-1, 0], [1, 20]] as const) {
      const half = new Mesh(new BoxGeometry(width, height, depth / 2).translate(0, 0, (side * depth) / 4), glass(side === 1));
      half.renderOrder = order;
      this.add(half);
    }
    const box = new BoxGeometry(width, height, depth);
    const edges = new EdgesGeometry(box);
    // The near edges catch the light. The far ones are seen through the glass, so they are faint.
    const place = edges.getAttribute("position");
    const colors = Array.from({ length: place.count }, (_, i) => [1, 1, 1, place.getZ(i) > 0 ? 1 : 0.22]).flat();
    edges.setAttribute("color", new Float32BufferAttribute(colors, 4));
    this.outline = new LineSegments(
      edges,
      new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: edge, depthTest: false, depthWrite: false }),
    );
    box.dispose();
    this.outline.renderOrder = 21;
    this.add(this.outline);
  }
}
