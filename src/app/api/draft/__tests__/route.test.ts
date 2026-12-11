import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import forecastJson from "@/lib/weather/__fixtures__/forecast.json";
import { parseForecast } from "@/lib/weather/fetchForecast";

vi.mock("@/lib/weather/server", () => ({
  loadForecast: vi.fn(async () => ({ data: parseForecast(forecastJson), fetchedAt: "", stale: false })),
}));
// Mit Key nie echt Claude aufrufen: runDraft ersetzen, resolveDay echt lassen.
vi.mock("@/lib/server/draftService", async (orig) => {
  const actual = await orig<typeof import("@/lib/server/draftService")>();
  return {
    ...actual,
    runDraft: vi.fn(async ({ emit }: { emit: (e: unknown) => void }) => emit({ type: "done", source: "claude", draft: {} })),
  };
});

const { POST } = await import("../route");
const { loadForecast } = await import("@/lib/weather/server");

function req(body: unknown, ip = "1.1.1.1") {
  return new Request("http://localhost/api/draft", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-11T09:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("POST /api/draft", () => {
  it("lehnt Anfragen ohne Datum ab", async () => {
    expect((await POST(req({}))).status).toBe(400);
  });

  it("meldet, wenn GeoSphere nicht erreichbar ist", async () => {
    vi.mocked(loadForecast).mockRejectedValueOnce(new Error("down"));
    const res = await POST(req({ date: "2026-12-12" }));
    expect(res.status).toBe(503);
    expect((await res.json()).message).toContain("GeoSphere");
  });

  it("lehnt Tage außerhalb von heute bis übermorgen ab", async () => {
    expect((await POST(req({ date: "2026-12-20" }))).status).toBe(404);
  });

  it("ohne Key: streamt den Regel-Entwurf (kein Rate-Limit nötig)", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const { runDraft } = await import("@/lib/server/draftService");
    const res = await POST(req({ date: "2026-12-12" }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("ndjson");
    expect(vi.mocked(runDraft).mock.lastCall?.[0].client).toBeNull();
  });

  it("mit Key: 11. Anfrage pro IP und Stunde → 429 mit Retry-After", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key-nicht-echt");
    for (let i = 0; i < 10; i++) {
      const res = await POST(req({ date: "2026-12-12" }, "7.7.7.7"));
      expect(res.status).toBe(200);
      await res.text();
    }
    const res = await POST(req({ date: "2026-12-12" }, "7.7.7.7"));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await res.json()).message).toBe("10 Entwürfe pro Stunde – bitte später erneut oder Regel-Entwurf nutzen.");
  });
});
