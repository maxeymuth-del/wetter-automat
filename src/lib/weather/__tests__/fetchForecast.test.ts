import { describe, expect, it, vi } from "vitest";
import forecastJson from "../__fixtures__/forecast.json";
import { CITIES } from "../cities";
import {
  FORECAST_ENDPOINT,
  ForecastError,
  buildForecastUrl,
  fetchForecast,
  parseForecast,
} from "../fetchForecast";

describe("buildForecastUrl", () => {
  it("fragt alle neun Städte und sieben Parameter in EINER Anfrage ab", () => {
    const url = new URL(buildForecastUrl());
    expect(`${url.origin}${url.pathname}`).toBe(FORECAST_ENDPOINT);
    expect(url.searchParams.getAll("parameters")).toEqual(["2t", "tp", "sf", "tcc", "10fg", "sund", "snowlmt"]);
    expect(url.searchParams.getAll("lat_lon")).toEqual(CITIES.map((c) => `${c.lat},${c.lon}`));
    expect(url.searchParams.get("output_format")).toBe("geojson");
  });
});

describe("parseForecast", () => {
  it("ordnet die Features in Anfrage-Reihenfolge den Städten zu", () => {
    const data = parseForecast(forecastJson);
    expect(data.cities).toHaveLength(9);
    expect(data.timestamps).toHaveLength(57);
    // Die Gitterpunkte liegen jeweils < 0,01° neben der angefragten Koordinate.
    forecastJson.features.forEach((f, i) => {
      const [lon, lat] = f.geometry.coordinates;
      expect(Math.abs(lat - data.cities[i].city.lat)).toBeLessThan(0.01);
      expect(Math.abs(lon - data.cities[i].city.lon)).toBeLessThan(0.01);
    });
  });

  it("lehnt eine Antwort mit falscher Anzahl Orte ab", () => {
    const broken = { ...forecastJson, features: forecastJson.features.slice(0, 8) };
    expect(() => parseForecast(broken)).toThrow(ForecastError);
  });

  it("lehnt eine Antwort ohne Parameter ab", () => {
    expect(() => parseForecast({ reference_time: "x", timestamps: ["x"], features: [{}] })).toThrow(
      /unerwartetes Format/,
    );
  });
});

describe("fetchForecast", () => {
  it("liefert geprüfte Daten", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(forecastJson)));
    const data = await fetchForecast(fetchMock as unknown as typeof fetch);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(data.cities[0].city.name).toBe("Wien");
  });

  it("meldet Netzwerkfehler verständlich", async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(fetchForecast(fetchMock as unknown as typeof fetch)).rejects.toThrow(
      "GeoSphere Austria ist nicht erreichbar.",
    );
  });

  it("meldet das Abruflimit (HTTP 429)", async () => {
    const fetchMock = vi.fn(async () => new Response("", { status: 429 }));
    await expect(fetchForecast(fetchMock as unknown as typeof fetch)).rejects.toThrow(/Abruflimit/);
  });
});
