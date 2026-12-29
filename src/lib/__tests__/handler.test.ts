import { describe, expect, it, vi } from "vitest";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { reviewResponseSchema } from "@/lib/schema";
import { createReviewHandler } from "@/lib/server/reviewHandler";
import { SAMPLES } from "@/lib/samples";

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://test/api/review", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

function setup(engine = "openai/gpt-oss-120b") {
  let time = 0;
  const extract = vi.fn(async (text: string) => ({ engine, proposals: rulesOnly(text) }));
  return { extract, handle: createReviewHandler(extract, () => time), advance: (ms: number) => (time += ms) };
}

describe("POST /api/review", () => {
  it("returns a valid review with full telemetry", async () => {
    const res = await setup().handle(post({ text: SAMPLES[3].text }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = reviewResponseSchema.parse(await res.json());
    expect(body.telemetry).toMatchObject({ engine: "openai/gpt-oss-120b", cached: false, negatedClaims: 2, vagueCount: 0 });
  });

  it.each([
    ["empty text", { text: "" }], ["whitespace", { text: " \n " }], ["missing text", {}],
    ["non-string text", { text: 5 }], ["broken JSON", "{nope"], ["6,001 characters", { text: "a".repeat(6001) }],
  ])("answers 400 for %s", async (_, body) => {
    const { handle, extract } = setup();
    const res = await handle(post(body));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toEqual(expect.any(String));
    expect(extract).not.toHaveBeenCalled();
  });

  it("accepts exactly 6,000 characters", async () => {
    expect((await setup().handle(post({ text: "a".repeat(6000) }))).status).toBe(200);
  });

  it("reuses the extraction for the same text within 60 seconds", async () => {
    const { handle, extract, advance } = setup();
    await handle(post({ text: SAMPLES[1].text }));
    const second = await (await handle(post({ text: SAMPLES[1].text }))).json();
    expect(second.telemetry.cached).toBe(true);
    expect(extract).toHaveBeenCalledTimes(1);
    advance(60_001);
    await handle(post({ text: SAMPLES[1].text }));
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("recomputes offsets when a cached text differs only in spacing", async () => {
    const { handle } = setup();
    await handle(post({ text: "Need a booking form" }));
    const text = "  Need   a  booking form";
    const body = await (await handle(post({ text }))).json();
    expect(body.telemetry.cached).toBe(true);
    const item = body.items.find((i: { sourceQuote: string | null }) => i.sourceQuote === "booking form");
    expect(text.slice(...(item.span as [number, number]))).toBe("booking form");
  });

  it("honours x-bypass-cache", async () => {
    const { handle, extract } = setup();
    await handle(post({ text: "Need a logo" }));
    const res = await handle(post({ text: "Need a logo" }, { "x-bypass-cache": "1" }));
    expect((await res.json()).telemetry.cached).toBe(false);
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("does not cache a rules-only result, so recovery is immediate", async () => {
    const { handle, extract } = setup("rules-only");
    await handle(post({ text: "Need a logo" }));
    await handle(post({ text: "Need a logo" }));
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("limits each address to 20 requests a minute", async () => {
    const { handle, advance } = setup();
    const from = (ip: string) => handle(post({ text: "Need a logo" }, { "x-forwarded-for": ip }));
    for (let i = 0; i < 20; i++) expect((await from("1.1.1.1")).status).toBe(200);
    const limited = await from("1.1.1.1");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await from("2.2.2.2")).status).toBe(200);
    advance(60_001);
    expect((await from("1.1.1.1")).status).toBe(200);
  });

  it("still answers with rules-only if extraction throws unexpectedly", async () => {
    const handle = createReviewHandler(async () => { throw new Error("boom"); });
    const res = await handle(post({ text: "Need a logo" }));
    expect(res.status).toBe(200);
    expect((await res.json()).telemetry.engine).toBe("rules-only");
  });
});
