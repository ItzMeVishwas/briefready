import { useEffect, useSyncExternalStore } from "react";

/** The two 3D scenes of the landing page: the story at the top ("gate"), and the finished brief at the end ("brief"). */
export type Scene = "gate" | "brief";

/**
 * The page keeps one 3D scene in the graphics card at a time. The story has it while any of it is on screen. The end
 * of the page gets it when it is near and the story is not. In between, whichever had it keeps it.
 */
export function createTurns() {
  const near: Record<Scene, boolean> = { gate: false, brief: false };
  const listeners = new Set<() => void>();
  let holder: Scene = "gate";
  return {
    holder: () => holder,
    report(scene: Scene, isNear: boolean) {
      near[scene] = isNear;
      const next = near.gate ? "gate" : near.brief ? "brief" : holder;
      if (next === holder) return;
      holder = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const turns = createTurns();

/** Says whether a scene is near, and answers whether it may draw. */
export function useTurn(scene: Scene, isNear: boolean): boolean {
  useEffect(() => {
    turns.report(scene, isNear);
    return () => turns.report(scene, false);
  }, [scene, isNear]);
  return useSyncExternalStore(turns.subscribe, () => turns.holder() === scene, () => scene === "gate");
}
