import { describe, expect, it } from "vitest";
import forecastJson from "../__fixtures__/forecast.json";
import {
  aggregateForecast,
  formatDayLong,
  formatViennaDateTime,
  hoursInViennaDay,
  partialLabel,
  viennaParts,
} from "../aggregate";
import { CITIES } from "../cities";
import { PARAMETERS, parseForecast, type ForecastData, type Series } from "../fetchForecast";

const H = 3_600_000;

/** Baut eine synthetische Prognose mit stündlichen Zeitstempeln. */
function synthetic(
  startIso: string,
  hours: number,
  values: Partial<Record<keyof Series, (i: number) => number | null>> = {},
): ForecastData {
  const start = Date.parse(startIso);
  const timestamps = Array.from({ length: hours }, (_, i) =>
    new Date(start + i * H).toISOString(),
  );
  const series = Object.fromEntries(
    PARAMETERS.map((p) => [p, timestamps.map((_, i) => (values[p] ? values[p](i) : 1))]),
  ) as Series;
  return {
    referenceTime: startIso,
    timestamps,
    cities: [{ city: CITIES[0], series }],
  };
}

describe("viennaParts", () => {
  it("rechnet Winterzeit (UTC+1) und Sommerzeit (UTC+2) richtig um", () => {
    expect(viennaParts(Date.parse("2026-12-11T23:00Z"))).toMatchObject({ date: "2026-12-12", hour: 0 });
    expect(viennaParts(Date.parse("2026-07-01T22:00Z"))).toMatchObject({ date: "2026-07-02", hour: 0 });
    expect(viennaParts(Date.parse("2026-07-01T21:59Z"))).toMatchObject({ date: "2026-07-01", hour: 23 });
  });
});

describe("hoursInViennaDay", () => {
  it("kennt 23-, 24- und 25-Stunden-Tage", () => {
    expect(hoursInViennaDay("2026-03-29")).toBe(23); // letzter Sonntag im März
    expect(hoursInViennaDay("2026-10-25")).toBe(25); // letzter Sonntag im Oktober
    expect(hoursInViennaDay("2026-12-11")).toBe(24);
    expect(hoursInViennaDay("2026-07-01")).toBe(24);
  });
});

describe("aggregateForecast – Tagesgrenze", () => {
  it("ordnet den Wert mit Zeitstempel 00:00 Wiener Zeit dem Vortag zu", () => {
    // 2026-12-11T23:00Z = 12.12. 00:00 Wien → beschreibt 23–24 Uhr am 11.12.
    const data = synthetic("2026-12-11T22:00Z", 3, {
      tp: (i) => [1, 5, 2][i],
      "2t": (i) => [3, 9, -4][i],
    });
    const { days } = aggregateForecast(data);
    expect(days.map((d) => d.date)).toEqual(["2026-12-11", "2026-12-12"]);
    expect(days[0].cities[0].precipMm).toBe(6);
    expect(days[0].cities[0].tMax).toBe(9);
    expect(days[1].cities[0].precipMm).toBe(2);
    expect(days[1].cities[0].tMin).toBe(-4);
  });
});

describe("aggregateForecast – Zeitumstellung", () => {
  it("Umstellung auf Sommerzeit: 29.3.2026 hat 23 Stunden und ist vollständig", () => {
    // Tag 29.3. Wien: 28.3. 23:00Z bis 29.3. 22:00Z → Stunden-Enden 29.3. 00:00Z … 22:00Z
    const data = synthetic("2026-03-28T00:00Z", 72, { tp: () => 1 });
    const day = aggregateForecast(data).days.find((d) => d.date === "2026-03-29")!;
    expect(day.hours).toBe(23);
    expect(day.hoursInDay).toBe(23);
    expect(day.partial).toBe(false);
    expect(day.cities[0].precipMm).toBe(23);
    expect(day.fromHour).toBe(0);
    expect(day.untilHour).toBe(24);
  });

  it("Umstellung auf Winterzeit: 25.10.2026 hat 25 Stunden und ist vollständig", () => {
    const data = synthetic("2026-10-24T00:00Z", 72, { sund: () => 3600 });
    const day = aggregateForecast(data).days.find((d) => d.date === "2026-10-25")!;
    expect(day.hours).toBe(25);
    expect(day.hoursInDay).toBe(25);
    expect(day.partial).toBe(false);
    expect(day.cities[0].sunHours).toBe(25);
  });
});

describe("aggregateForecast – Teil-Tage", () => {
  it("kennzeichnet Anfang und Ende der Prognose", () => {
    // Erstes Stunden-Ende 07:00Z = 08:00 Wien → Werte ab 7 Uhr
    // Letztes Stunden-Ende 15:00Z am Folgetag = 16:00 Wien → Werte bis 16 Uhr
    const data = synthetic("2026-12-11T07:00Z", 33);
    const [first, second] = aggregateForecast(data).days;
    expect(first).toMatchObject({ date: "2026-12-11", partial: true, fromHour: 7, untilHour: 24 });
    expect(second).toMatchObject({ date: "2026-12-12", partial: true, fromHour: 0, untilHour: 16 });
    expect(partialLabel(first)).toBe("Werte ab 7 Uhr");
    expect(partialLabel(second)).toBe("Werte bis 16 Uhr");
    expect(partialLabel({ partial: false, fromHour: 0, untilHour: 24 })).toBe("");
    expect(partialLabel({ partial: true, fromHour: 7, untilHour: 16 })).toBe("Werte von 7 bis 16 Uhr");
  });

  it("erkennt Lücken in der Zeitreihe als Teil-Tag", () => {
    const data = synthetic("2026-12-11T23:00Z", 26);
    data.timestamps.splice(5, 1);
    for (const p of PARAMETERS) data.cities[0].series[p].splice(5, 1);
    const day = aggregateForecast(data).days.find((d) => d.date === "2026-12-12")!;
    expect(day.partial).toBe(true);
  });

  it("ignoriert null-Werte und liefert null, wenn ein Tag gar keine Werte hat", () => {
    const data = synthetic("2026-12-12T00:00Z", 24, {
      "2t": (i) => (i === 3 ? null : i),
      snowlmt: () => null,
    });
    const c = aggregateForecast(data).days[0].cities[0];
    expect(c.tMin).toBe(0);
    expect(c.tMax).toBe(23);
    expect(c.snowLineMinM).toBeNull();
  });
});

describe("aggregateForecast – Schneefallgrenze", () => {
  it("wertet nur Stunden mit Niederschlag", () => {
    const data = synthetic("2026-12-12T00:00Z", 24, {
      tp: (i) => (i === 10 || i === 11 ? 0.4 : 0),
      snowlmt: (i) => (i === 10 ? 900 : i === 11 ? 700 : 100),
    });
    expect(aggregateForecast(data).days[0].cities[0].snowLineMinM).toBe(700);
  });
  it("liefert null, wenn es am Tag keinen Niederschlag gibt", () => {
    const data = synthetic("2026-12-12T00:00Z", 24, { tp: () => 0, snowlmt: () => 300 });
    expect(aggregateForecast(data).days[0].cities[0].snowLineMinM).toBeNull();
  });
});

describe("aggregateForecast – echte GeoSphere-Antwort (Fixture)", () => {
  const data = parseForecast(forecastJson);
  const agg = aggregateForecast(data);

  it("liefert drei Wiener Tage für alle neun Städte", () => {
    expect(agg.referenceTime).toBe("2026-12-11T03:00+00:00");
    expect(agg.days.map((d) => d.date)).toEqual(["2026-12-11", "2026-12-12", "2026-12-13"]);
    for (const d of agg.days) expect(d.cities.map((c) => c.city.name)).toEqual(CITIES.map((c) => c.name));
    expect(agg.days.reduce((n, d) => n + d.hours, 0)).toBe(data.timestamps.length);
  });

  it("kennzeichnet heute und übermorgen als Teil-Tage, morgen als vollständig", () => {
    const [d0, d1, d2] = agg.days;
    expect(d0).toMatchObject({ partial: true, fromHour: 7, untilHour: 24 });
    expect(d1).toMatchObject({ partial: false, hours: 24 });
    expect(d2).toMatchObject({ partial: true, fromHour: 0, untilHour: 16 });
    expect(partialLabel(d2)).toBe("Werte bis 16 Uhr");
  });

  it("verdichtet Wien am 12.12. wie eine unabhängige Nachrechnung", () => {
    // 12.12. in Wien (UTC+1) = Stunden-Enden 12.12. 00:00Z bis 23:00Z
    const from = Date.parse("2026-12-12T00:00Z");
    const to = Date.parse("2026-12-12T23:00Z");
    const idx = data.timestamps
      .map((t, i) => [Date.parse(t), i] as const)
      .filter(([t]) => t >= from && t <= to)
      .map(([, i]) => i);
    expect(idx).toHaveLength(24);
    const s = data.cities[0].series;
    const vals = (k: keyof Series) => idx.map((i) => s[k][i] as number);
    const wien = agg.days[1].cities[0];
    expect(wien.city.name).toBe("Wien");
    expect(wien.tMin).toBe(Math.min(...vals("2t")));
    expect(wien.tMax).toBe(Math.max(...vals("2t")));
    expect(wien.precipMm).toBeCloseTo(vals("tp").reduce((a, b) => a + b, 0), 9);
    expect(wien.snowMm).toBeCloseTo(vals("sf").reduce((a, b) => a + b, 0), 9);
    expect(wien.sunHours).toBeCloseTo(vals("sund").reduce((a, b) => a + b, 0) / 3600, 9);
    expect(wien.gustMaxKmh).toBeCloseTo(Math.max(...vals("10fg")) * 3.6, 9);
    const wetIdx = idx.filter((i) => (s.tp[i] as number) > 0);
    expect(wetIdx.length).toBeGreaterThan(0);
    expect(wien.snowLineMinM).toBe(Math.min(...wetIdx.map((i) => s.snowlmt[i] as number)));
  });
});

describe("Datumsformate", () => {
  it("schreibt Wochentag und Monat österreichisch", () => {
    expect(formatDayLong("2026-12-11")).toBe("Freitag, 11. Dezember");
    expect(formatDayLong("2027-01-04")).toBe("Montag, 4. Jänner");
  });
  it("zeigt den Modelllauf in Wiener Zeit", () => {
    expect(formatViennaDateTime("2026-12-11T03:00+00:00")).toBe("11.12.2026, 04:00 Uhr");
    expect(formatViennaDateTime("2026-07-01T03:00Z")).toBe("01.07.2026, 05:00 Uhr");
  });
});
