import { Texture, WebGLRenderer, type Camera, type Material, type Object3D, type Scene, type WebGLRenderTarget } from "three";

/** What a stage element reports in `data-webgl`. Only "ready" means the 3D scene is on screen. */
export type StageStatus = "loading" | "ready" | "static" | "unavailable";

/** Pointer position over the window, from -1 to 1 on both axes, already smoothed. */
export interface Pointer {
  x: number;
  y: number;
}

export interface StageScene {
  scene: Scene;
  camera: Camera;
  /** `room` is how much further the canvas reaches than the stage, in pixels. */
  resize: (width: number, height: number, room: { above: number; below: number }) => void;
  /** How long the scene plays, in seconds. A scene that only answers the pointer lasts 0. */
  duration: number;
  /**
   * Moves the scene to a time in seconds. `scroll` is how far the stage has left the top, 0 to 1, and `step`
   * is the time since the last frame. Returns whether something besides the timeline is still moving.
   */
  update: (time: number, pointer: Pointer, scroll: number, step: number) => boolean;
  /** Which of its parts lies under a point on the canvas, given from -1 to 1 with y upwards. */
  pick?: (x: number, y: number) => number | null;
  /** Runs before each frame is drawn, for a scene that needs a picture of itself first. */
  beforeFrame?: (renderer: WebGLRenderer) => void;
  /** Where that picture is drawn. What is drawn there needs programs of its own. */
  picture?: WebGLRenderTarget;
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
/** Slower than about 30 frames a second, so draw fewer pixels. */
const SLOW_FRAME_MS = 34;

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
  let ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  renderer.setPixelRatio(ratio);
  host.append(canvas);

  const goal: Pointer = { x: 0, y: 0 };
  const pointer: Pointer = { x: 0, y: 0 };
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
  let slow = 0;
  let sampled = 0;
  /** Where the mouse is over the canvas, and what lay under it in the last frame. */
  let over: Pointer | null = null;
  let under: number | null = null;

  const draw = (now: number) => {
    frame = 0;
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
    const box = host.getBoundingClientRect();
    const busy = stage.update(time, pointer, Math.min(1, Math.max(0, -box.top / Math.max(1, box.height))), step);
    if (time !== before) onProgress?.(stage.duration ? time / stage.duration : 0);
    if (motion !== "done" && glideTo === null && time >= stage.duration) setMotion("done");
    stage.beforeFrame?.(renderer);
    renderer.render(stage.scene, stage.camera);
    if (refused) return giveUp();
    if (!drawn) {
      drawn = true;
      onStatus("ready");
    }
    // Asked after each frame, because the scene can move under a mouse that stays still.
    if (over) point(over);
    if (motion === "playing" || busy) easeOff(gap);
    const settling = Math.abs(goal.x - pointer.x) + Math.abs(goal.y - pointer.y) > 0.004;
    if ((motion === "playing" && started) || glideTo !== null || busy || settling) schedule();
    else last = 0;
  };
  const point = ({ x, y }: Pointer) => {
    const part = stage.pick?.(x, y) ?? null;
    if (part === under) return;
    under = part;
    host.style.cursor = part === null ? "" : "pointer";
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
  /** On a weak graphics card, trades sharpness for a steady frame rate. */
  const easeOff = (gap: number) => {
    sampled++;
    if (gap > SLOW_FRAME_MS) slow++;
    if (sampled < 45) return;
    if (slow > 22 && ratio > 0.75) {
      ratio = Math.max(0.75, ratio * 0.7);
      renderer.setPixelRatio(ratio);
    }
    sampled = slow = 0;
  };
  const schedule = () => {
    if (!frame && compiled && !refused && onScreen && !document.hidden) frame = requestAnimationFrame(draw);
  };
  const pause = () => {
    cancelAnimationFrame(frame);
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
  const onClick = (event: MouseEvent) => {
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
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  // Drawing at once would stop the whole page until the graphics driver has built every program. This waits beside it.
  const programs = [renderer.compileAsync(stage.scene, stage.camera)];
  if (stage.picture) {
    renderer.setRenderTarget(stage.picture);
    programs.push(renderer.compileAsync(stage.scene, stage.camera));
    renderer.setRenderTarget(null);
  }
  void Promise.allSettled(programs).then(() => {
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
    onOut();
    canvas.removeEventListener("webglcontextlost", onLost);
    canvas.removeEventListener("webglcontextrestored", onRestored);
    stage.dispose?.();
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
