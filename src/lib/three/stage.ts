import {
  Camera, CustomBlending, LinearSRGBColorSpace, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, Scene, ShaderMaterial, Texture, WebGLRenderer, WebGLRenderTarget,
  type Material, type Object3D,
} from "three";
import { createDetail } from "./detail";
import { createHold, createSway } from "./feel";

/** What a stage element reports in `data-webgl`. Only "ready" means the 3D scene is on screen. */
export type StageStatus = "loading" | "ready" | "static" | "unavailable";

/** Pointer position over the window, from -1 to 1 on both axes, already smoothed. */
export interface Pointer {
  x: number;
  y: number;
}

/** The pointer, and what a hand on the glass does to it. Both stay 0 where nobody can take hold of the scene. */
export interface Hand extends Pointer {
  turn: number;
  lean: number;
  /** How much the scene feels the speed of the scroll, from -1 to 1. Always 0 for a reader who asked for less motion. */
  sway: number;
}

/** The layer of everything that is traced ray by ray. It can be drawn in less detail than the words in front of it. */
export const GLASS = 1;

export interface StageScene {
  scene: Scene;
  camera: Camera;
  /** `room` is how much further the canvas reaches than the stage, in pixels. */
  resize: (width: number, height: number, room: { above: number; below: number }) => void;
  /** How long the scene plays, in seconds. A scene that only answers the pointer lasts 0. */
  duration: number;
  /**
   * Moves the scene to a time in seconds. `scroll` is how far the stage has left the top, 0 to 1, `step` is the
   * time since the last frame, and `ratio` is how many pixels of glass are drawn for one pixel of the page.
   * Returns whether something besides the timeline is still moving.
   */
  update: (time: number, pointer: Hand, scroll: number, step: number, ratio: number) => boolean;
  /** Which of its parts lies under a point on the canvas, given from -1 to 1 with y upwards. */
  pick?: (x: number, y: number) => number | null;
  /** Whether there is something to take hold of at such a point. Without it the scene cannot be turned. */
  solid?: (x: number, y: number) => boolean;
  dispose?: () => void;
}

export type Motion = "playing" | "paused" | "done";

interface StageOptions {
  onStatus: (status: StageStatus) => void;
  onMotion?: (motion: Motion) => void;
  /** The place on the timeline, 0 to 1, after each frame that moved it. */
  onProgress?: (at: number) => void;
  /** The mouse has come to rest on another part of the scene, or a finger has tapped one. */
  onPick?: (part: number) => void;
  /** Another part lies under the mouse now, or none. */
  onOver?: (part: number | null) => void;
  /** A part was clicked or tapped. */
  onTap?: (part: number) => void;
  /** How much of the stage has to be on screen before the scene starts to play, 0 to 1. */
  startAt?: number;
  /** How many pixels further the canvas reaches than the stage, behind the text there, so nothing is cut off at its edge. */
  room: { above: number; below: number };
}

export interface Stage {
  /** Plays or pauses. Playing a finished scene starts it again. */
  toggle: () => void;
  /** Goes to a place on the timeline, 0 to 1, and stays there. `glide` travels instead of jumping. */
  seek: (at: number, glide?: boolean) => void;
  /** Draws again after something in the scene was changed from outside. */
  wake: () => void;
  dispose: () => void;
}

const MAX_PIXEL_RATIO = 2;
/** How long the scene has to stand still before it is drawn once more in full detail. */
const REST_MS = 250;
/** How many pixels a press may wander and still be a press. */
const SLOP = 6;

/** Draws the glass in fewer pixels, spreads it over the canvas, and puts everything else on top at full sharpness. */
function createRough() {
  const target = new WebGLRenderTarget(1, 1, { samples: 4 });
  const sheet = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D uMap; varying vec2 vUv; void main() { gl_FragColor = texture2D(uMap, vUv); }",
      uniforms: { uMap: { value: target.texture } },
      transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }),
  );
  sheet.frustumCulled = false;
  const page = new Scene().add(sheet);
  const eye = new Camera();
  return {
    draw(renderer: WebGLRenderer, { scene, camera }: StageScene, detail: number) {
      const { width, height } = renderer.domElement;
      target.setSize(Math.max(1, Math.round(width * detail)), Math.max(1, Math.round(height * detail)));
      camera.layers.set(GLASS);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(page, eye);
      renderer.autoClear = false;
      camera.layers.set(0);
      renderer.render(scene, camera);
      renderer.autoClear = true;
    },
    dispose() {
      target.dispose();
      disposeTree(page);
    },
  };
}

/**
 * Runs a scene in a canvas of its own. `dispose` removes every trace of it. Once the scene has played,
 * a frame is drawn only when the size, the scroll position or the pointer changes.
 *
 * Next.js hides a page rather than unmounting it, and runs effects again when it returns. A canvas
 * whose context was released can never draw again, so each run makes a new one.
 */
export function mountStage(host: HTMLElement, build: () => StageScene, { onStatus, onMotion, onProgress, onPick, onOver, onTap, startAt = 0, room }: StageOptions): Stage {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = `position:absolute;left:0;top:-${room.above}px;width:100%;height:calc(100% + ${room.above + room.below}px);display:block;pointer-events:none`;

  let renderer: WebGLRenderer;
  try {
    // Asking first keeps Three.js from logging an error where WebGL is switched off.
    const attributes = { alpha: true, antialias: true, powerPreference: "low-power" } as const;
    const context = canvas.getContext("webgl2", attributes) as WebGL2RenderingContext | null;
    if (!context) throw new Error("WebGL 2 is not available");
    renderer = new WebGLRenderer({ canvas, context, ...attributes });
  } catch {
    onStatus("unavailable");
    return { toggle: () => {}, seek: () => {}, wake: () => {}, dispose: () => {} };
  }

  const stage = build();
  // Shaders write their colours as they are. Saying so here lets one program draw to the canvas and to a texture.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  renderer.setPixelRatio(ratio);
  const detail = createDetail();
  let rough: ReturnType<typeof createRough> | undefined;
  let rest = 0;
  /** The next frame is the last one before the scene stands still, so it may take its time. */
  let still = false;
  host.append(canvas);

  const goal: Pointer = { x: 0, y: 0 };
  const pointer: Hand = { x: 0, y: 0, turn: 0, lean: 0, sway: 0 };
  const hold = createHold();
  const sway = createSway();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  let scrolledTo = window.scrollY;
  /** The finger or button that is down on the glass, and whether it has begun to turn it. */
  let grip: { id: number; x: number; turning: boolean } | null = null;
  /** A turn ends with a click of its own, which chooses nothing. */
  let turned = false;
  let frame = 0;
  let last = 0;
  let time = 0;
  let glideTo: number | null = null;
  let motion: Motion = "playing";
  let onScreen = true;
  let started = startAt === 0;
  let drawn = false;
  let compiled = false;
  /** A graphics driver turned down one of the scene's programs, so part of it would be missing. */
  let refused = false;
  renderer.debug.onShaderError = (gl, program, _vertex, fragment) => {
    refused = true;
    console.warn("This graphics driver cannot run the 3D scene.", gl.getProgramInfoLog(program), gl.getShaderInfoLog(fragment));
  };
  /** Where the mouse is over the canvas, and what lay under it in the last frame. */
  let over: Pointer | null = null;
  let under: number | null = null;

  const draw = (now: number) => {
    frame = 0;
    clearTimeout(rest);
    const fine = still ? 1 : detail.now;
    still = false;
    const gap = last ? now - last : 16;
    last = now;
    // A long gap means the page was paused, so the scene picks up where it stopped.
    const step = Math.min(gap, 50) / 1000;
    const before = time;
    if (glideTo !== null) {
      time += (glideTo - time) * (1 - Math.exp(-step / 0.28));
      if (Math.abs(glideTo - time) < 0.01) {
        time = glideTo;
        glideTo = null;
      }
    } else if (motion === "playing" && started) time = Math.min(time + step, stage.duration);
    const follow = 1 - Math.exp(-Math.min(gap, 50) / 220);
    pointer.x += (goal.x - pointer.x) * follow;
    pointer.y += (goal.y - pointer.y) * follow;
    // A jump to another place, or a scroll while the glass was out of sight, is no more than one hard push.
    const moved = calm.matches ? 0 : Math.min(0.25, Math.max(-0.25, (window.scrollY - scrolledTo) / Math.max(1, window.innerHeight)));
    scrolledTo = window.scrollY;
    const swaying = sway.step(moved, step);
    pointer.sway = sway.now;
    const swinging = hold.step(step) || swaying;
    pointer.turn = hold.turn;
    pointer.lean = hold.lean;
    const box = host.getBoundingClientRect();
    const busy = stage.update(time, pointer, Math.min(1, Math.max(0, -box.top / Math.max(1, box.height))), step, ratio * fine) || swinging;
    if (time !== before) onProgress?.(stage.duration ? time / stage.duration : 0);
    if (motion !== "done" && glideTo === null && time >= stage.duration) setMotion("done");
    if (fine === 1) {
      stage.camera.layers.enableAll();
      renderer.render(stage.scene, stage.camera);
    } else (rough ??= createRough()).draw(renderer, stage, fine);
    if (refused) return giveUp();
    if (!drawn) {
      drawn = true;
      onStatus("ready");
    }
    // Asked after each frame, because the scene can move under a mouse that stays still.
    if (over && !grip?.turning) point(over);
    if (motion === "playing" || busy) detail.took(gap);
    const settling = Math.abs(goal.x - pointer.x) + Math.abs(goal.y - pointer.y) > 0.004;
    if ((motion === "playing" && started) || glideTo !== null || busy || settling) schedule();
    else {
      last = 0;
      if (fine < 1) {
        rest = window.setTimeout(() => {
          still = true;
          schedule();
        }, REST_MS);
      }
    }
  };
  const point = ({ x, y }: Pointer) => {
    const part = stage.pick?.(x, y) ?? null;
    host.style.cursor = part !== null ? "pointer" : stage.solid?.(x, y) ? "grab" : "";
    if (part === under) return;
    under = part;
    onOver?.(part);
    if (part !== null) onPick?.(part);
  };
  const place = (event: MouseEvent): Pointer => {
    const box = canvas.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * 2 - 1, y: 1 - ((event.clientY - box.top) / box.height) * 2 };
  };
  const setMotion = (next: Motion) => {
    motion = next;
    onMotion?.(next);
  };
  const toggle = () => {
    glideTo = null;
    if (motion === "done") time = 0;
    setMotion(motion === "playing" ? "paused" : "playing");
    schedule();
  };
  const seek = (at: number, glide = false) => {
    const target = Math.min(1, Math.max(0, at)) * stage.duration;
    if (glide) glideTo = target;
    else {
      glideTo = null;
      time = target;
    }
    if (motion !== "paused") setMotion("paused");
    // A jump is over before the next frame looks for a change, so it is reported here.
    if (!glide) onProgress?.(stage.duration ? time / stage.duration : 0);
    schedule();
  };
  const schedule = () => {
    if (!frame && compiled && !refused && onScreen && !document.hidden) frame = requestAnimationFrame(draw);
  };
  const pause = () => {
    cancelAnimationFrame(frame);
    clearTimeout(rest);
    frame = last = 0;
  };

  const resized = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height + room.above + room.below, false);
    stage.resize(width, height, room);
    schedule();
  });
  resized.observe(host);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (entry.intersectionRatio >= startAt) started = true;
    if (onScreen) schedule();
    else pause();
  }, { threshold: [0, startAt] });
  seen.observe(host);

  const onVisibility = () => (document.hidden ? pause() : schedule());
  const onPointer = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    goal.x = (event.clientX / window.innerWidth) * 2 - 1;
    goal.y = (event.clientY / window.innerHeight) * 2 - 1;
    schedule();
  };
  const onHover = (event: PointerEvent) => {
    if (event.pointerType === "mouse") over = place(event);
  };
  const onOut = () => {
    if (under !== null) onOver?.(null);
    over = under = null;
    host.style.cursor = "";
  };
  const onDown = (event: PointerEvent) => {
    turned = false;
    if (event.button || grip) return;
    const { x, y } = place(event);
    if (stage.solid?.(x, y)) grip = { id: event.pointerId, x: event.clientX, turning: false };
  };
  const onDrag = (event: PointerEvent) => {
    if (event.pointerId !== grip?.id) return;
    if (!grip.turning) {
      if (Math.abs(event.clientX - grip.x) < SLOP) return;
      grip.turning = turned = true;
      hold.take(event.clientX);
      host.setPointerCapture(event.pointerId);
      host.style.cursor = "grabbing";
    }
    hold.move(event.clientX);
    schedule();
  };
  const onLetGo = (event: PointerEvent) => {
    if (event.pointerId !== grip?.id) return;
    if (grip.turning) {
      hold.release();
      host.style.cursor = "";
      schedule();
    }
    grip = null;
  };
  /** Or a hand that turns the glass would mark the words beside it. */
  const onPress = (event: MouseEvent) => {
    if (grip) event.preventDefault();
  };
  const onClick = (event: MouseEvent) => {
    if (turned) return;
    under = null;
    point(place(event));
    if (under !== null) onTap?.(under);
  };
  const giveUp = () => {
    pause();
    canvas.style.visibility = "hidden";
    onStatus("unavailable");
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    giveUp();
  };
  const onRestored = () => {
    canvas.style.visibility = "";
    drawn = false;
    schedule();
  };
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", schedule, { passive: true });
  host.addEventListener("pointermove", onHover, { passive: true });
  host.addEventListener("pointerleave", onOut);
  host.addEventListener("click", onClick);
  if (stage.solid) {
    // A finger still scrolls the page up and down.
    host.style.touchAction = "pan-y pinch-zoom";
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("mousedown", onPress);
    host.addEventListener("pointermove", onDrag);
    host.addEventListener("pointerup", onLetGo);
    host.addEventListener("pointercancel", onLetGo);
  }
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  // Drawing at once would stop the whole page until the graphics driver has built every program. This waits beside it.
  void renderer.compileAsync(stage.scene, stage.camera).catch(() => {}).then(() => {
    compiled = true;
    schedule();
  });

  const dispose = () => {
    pause();
    onScreen = false;
    resized.disconnect();
    seen.disconnect();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("scroll", schedule);
    host.removeEventListener("pointermove", onHover);
    host.removeEventListener("pointerleave", onOut);
    host.removeEventListener("click", onClick);
    host.removeEventListener("pointerdown", onDown);
    host.removeEventListener("mousedown", onPress);
    host.removeEventListener("pointermove", onDrag);
    host.removeEventListener("pointerup", onLetGo);
    host.removeEventListener("pointercancel", onLetGo);
    host.style.touchAction = "";
    onOut();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    stage.dispose?.();
    rough?.dispose();
    disposeTree(stage.scene);
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
  return { toggle, seek, wake: schedule, dispose };
}

/** Frees every geometry, material and texture under an object, including textures held in uniforms. */
function disposeTree(root: Object3D) {
  root.traverse((object) => {
    const { geometry, material } = object as Object3D & { geometry?: { dispose: () => void }; material?: Material | Material[] };
    geometry?.dispose();
    for (const one of material ? [material].flat() : []) {
      const uniforms = (one as { uniforms?: Record<string, { value: unknown }> }).uniforms ?? {};
      for (const value of [...Object.values(one), ...Object.values(uniforms).map((u) => u.value)]) {
        if (value instanceof Texture) value.dispose();
      }
      one.dispose();
    }
  });
  root.clear();
}
