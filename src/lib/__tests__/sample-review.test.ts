import { describe, expect, it, vi } from "vitest";
import { requestReview } from "@/lib/client/requestReview";
import { rulesOnly } from "@/lib/fallback/rulesOnly";
import { SAMPLES } from "@/lib/samples";
import { reviewResponseSchema } from "@/lib/schema";
import { createReviewHandler } from "@/lib/server/reviewHandler";
import { createSampleHandler } from "@/lib/server/sampleHandler";

const [, salon] = SAMPLES;
const MINUTE = 60_000;

function setup(engine = "openai/gpt-oss-120b") {
  let time = Date.UTC(2026, 11, 29, 17, 0);
  const extract = vi.fn(async (text: string) => ({ engine, proposals: rulesOnly(text) }));
  return { extract, handle: createSampleHandler(extract, () => time), advance: (ms: number) => (time += ms) };
}

describe("GET a sample review", () => {
  it("answers with a dated review that every visitor can share for a day", async () => {
    const res = await setup().handle("case-2");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=86400, stale-while-revalidate=86400");
    const { telemetry } = reviewResponseSchema.parse(await res.json());
    expect(telemetry).toMatchObject({ engine: "openai/gpt-oss-120b", cached: false, reviewedAt: "2026-12-29T17:00:00.000Z" });
  });

  it("keeps a backup model's answer for minutes only, so the first model gets another turn", async () => {
    const { handle, extract, advance } = setup("openai/gpt-oss-20b");
    const res = await handle("case-2");
    expect(res.headers.get("cache-control")).toBe("public, max-age=0, s-maxage=300");
    advance(5 * MINUTE + 1);
    await handle("case-2");
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("never keeps a rules-only answer", async () => {
    const { handle, extract } = setup("rules-only");
    expect((await handle("case-2")).headers.get("cache-control")).toBe("no-store");
    await handle("case-2");
    expect(extract).toHaveBeenCalledTimes(2);
  });

  it("asks the AI once when several people open a sample together", async () => {
    const { handle, extract } = setup();
    await Promise.all([handle("case-2"), handle("case-2"), handle("case-2")]);
    expect(extract).toHaveBeenCalledTimes(1);
  });

  it("says when an answer is a saved one, and when it was made", async () => {
    const { handle, advance } = setup();
    await handle("case-2");
    advance(90 * MINUTE);
    const { telemetry } = await (await handle("case-2")).json();
    expect(telemetry).toMatchObject({ cached: true, reviewedAt: "2026-12-29T17:00:00.000Z" });
  });

  it("answers 404 for anything but the four samples, without asking the AI", async () => {
    const { handle, extract } = setup();
    for (const id of ["case-5", "constructor", ""]) {
      const res = await handle(id);
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    expect(extract).not.toHaveBeenCalled();
  });

  it("still answers when the AI fails outright", async () => {
    const res = await createSampleHandler(async () => { throw new Error("boom"); })("case-4");
    expect(res.status).toBe(200);
    expect((await res.json()).telemetry.engine).toBe("rules-only");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("which address the browser uses", () => {
  const sample = setup().handle;
  const posted = createReviewHandler(async (text) => ({ engine: "openai/gpt-oss-120b", proposals: rulesOnly(text) }));
  const recorder = (age?: string) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetcher = async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (init.method === "POST") return posted(new Request(`http://test${url}`, init));
      const res = await sample(url.split("/").at(-1)!);
      if (age) res.headers.set("age", age);
      return res;
    };
    return { calls, fetcher };
  };
  const guard = { piiOn: true, names: [] };

  it("opens an untouched sample by its shared address", async () => {
    const { calls, fetcher } = recorder();
    await requestReview(salon.text, guard, fetcher);
    expect(calls.map((c) => c.url)).toEqual(["/api/review/sample/case-2"]);
    expect(calls[0].init.body).toBeUndefined();
  });

  it("calls a result saved when the network served an earlier copy", async () => {
    const { fetcher } = recorder("840");
    expect((await requestReview(salon.text, guard, fetcher)).telemetry.cached).toBe(true);
  });

  it("runs live, past every cache, when asked to", async () => {
    const { calls, fetcher } = recorder();
    const { telemetry } = await requestReview(salon.text, { ...guard, live: true }, fetcher);
    expect(calls[0]).toMatchObject({ url: "/api/review", init: { method: "POST" } });
    expect(new Headers(calls[0].init.headers).get("x-bypass-cache")).toBe("1");
    expect(telemetry.cached).toBe(false);
  });

  it.each([
    ["an edited sample", `${salon.text} Thanks!`, guard],
    ["a sample with a hidden name in it", salon.text, { piiOn: true, names: ["salon"] }],
    ["the user's own message", "Need a logo", guard],
  ])("never puts %s in a shared address", async (_, text, options) => {
    const { calls, fetcher } = recorder();
    await requestReview(text, options, fetcher);
    expect(calls.map((c) => c.url)).toEqual(["/api/review"]);
  });
});
