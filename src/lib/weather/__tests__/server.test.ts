import { describe, expect, it, vi } from "vitest";
import forecastJson from "../__fixtures__/forecast.json";
import { parseForecast } from "../fetchForecast";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));
const fetchMock = vi.fn();
vi.mock("../fetchForecast", async (orig) => ({
  ...(await orig<typeof import("../fetchForecast")>()),
  fetchForecast: () => fetchMock(),
}));

describe("loadForecast: Rückfall auf die letzten Daten", () => {
  it("wirft ohne gespeicherte Daten, liefert danach die letzten mit stale: true", async () => {
    const { loadForecast } = await import("../server");
    fetchMock.mockRejectedValueOnce(new Error("down"));
    await expect(loadForecast()).rejects.toThrow("down");

    const data = parseForecast(forecastJson);
    fetchMock.mockResolvedValueOnce(data);
    expect((await loadForecast()).stale).toBe(false);

    fetchMock.mockRejectedValueOnce(new Error("down"));
    const r = await loadForecast();
    expect(r.stale).toBe(true);
    expect(r.data).toBe(data);
  });
});

describe("GEOSPHERE_ENDPOINT", () => {
  it("ersetzt die Adresse nur, wenn gesetzt", async () => {
    const { buildForecastUrl, FORECAST_ENDPOINT } = await import("../fetchForecast");
    expect(buildForecastUrl().startsWith(FORECAST_ENDPOINT)).toBe(true);
    vi.stubEnv("GEOSPHERE_ENDPOINT", "https://example.invalid/x");
    expect(buildForecastUrl().startsWith("https://example.invalid/x?")).toBe(true);
    vi.unstubAllEnvs();
  });
});
