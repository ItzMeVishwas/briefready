import { firstLook } from "../workspace/first-look";

addEventListener("message", ({ data: { id, text } }: MessageEvent<{ id: number; text: string }>) => {
  postMessage({ id, look: firstLook(text) });
});
