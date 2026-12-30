/** Whether a graphics card draws the page, or the processor stands in for one. That is far too slow for these scenes. */
export const drawnBySoftware = (renderer: string) =>
  /swiftshader|llvmpipe|softpipe|mesa offscreen|basic render|software (?:renderer|rasterizer|adapter)/i.test(renderer);

/** Whether the scenes can run here. Asked before any 3D code is loaded, so a machine that cannot draw them pays nothing. */
export function canDraw(): boolean {
  const context = document.createElement("canvas").getContext("webgl2", { powerPreference: "low-power" });
  if (!context) return false;
  let renderer = String(context.getParameter(context.RENDERER) ?? "");
  // Chrome and Safari only give the real name through an extension, and Firefox warns when it is used.
  const named = renderer === "WebKit WebGL" && context.getExtension("WEBGL_debug_renderer_info");
  if (named) renderer = String(context.getParameter(named.UNMASKED_RENDERER_WEBGL) ?? "");
  context.getExtension("WEBGL_lose_context")?.loseContext();
  return !drawnBySoftware(renderer);
}
