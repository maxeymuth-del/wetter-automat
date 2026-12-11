import type { City } from "./cities";
import type { ForecastData, Series } from "./fetchForecast";
import { msToKmh, secondsToHours } from "./rounding";

export const TIME_ZONE = "Europe/Vienna";
const HOUR_MS = 3_600_000;

/** Verdichtete Fakten einer Stadt für einen Wiener Kalendertag (ungerundet). */
export interface CityDayFacts {
  city: City;
  tMin: number | null;
  tMax: number | null;
  /** Niederschlagssumme in mm */
  precipMm: number | null;
  /** Schneefallsumme in mm Wasseräquivalent */
  snowMm: number | null;
  sunHours: number | null;
  gustMaxKmh: number | null;
  /**
   * Niedrigste Schneefallgrenze in m über Grund – nur aus Stunden mit Niederschlag
   * (tp > 0). Ohne Niederschlag am Tag: null.
   */
  snowLineMinM: number | null;
  cloudMeanPct: number | null;
}

export interface DayFacts {
  /** Wiener Kalendertag, `YYYY-MM-DD` */
  date: string;
  /** Anzahl der Stunden, die in diesen Tag fallen */
  hours: number;
  /** Anzahl der Stunden, die dieser Tag hat (23, 24 oder 25 wegen Zeitumstellung) */
  hoursInDay: number;
  /** true, wenn nicht der ganze Tag von der Prognose abgedeckt ist */
  partial: boolean;
  /** Lokale Stunde, ab der Werte vorliegen (0 = ab Mitternacht) */
  fromHour: number;
  /** Lokale Stunde, bis zu der Werte vorliegen (24 = bis Mitternacht) */
  untilHour: number;
  cities: CityDayFacts[];
}

export interface AggregatedForecast {
  referenceTime: string;
  days: DayFacts[];
}

const partsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Kalendertag und Uhrzeit in Wien für einen UTC-Zeitpunkt – über Intl, ohne feste Offsets. */
export function viennaParts(ms: number): { date: string; hour: number; minute: number } {
  const parts = Object.fromEntries(
    partsFormatter.formatToParts(new Date(ms)).map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

/**
 * Wie viele Stunden hat der Wiener Kalendertag `date`? (23 bei Umstellung auf
 * Sommerzeit, 25 bei Umstellung auf Winterzeit, sonst 24.)
 */
export function hoursInViennaDay(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  // Mittag UTC liegt sicher am selben Wiener Tag; von dort zu den Tagesgrenzen zählen.
  const noon = Date.UTC(y, m - 1, d, 12);
  let start = noon;
  while (viennaParts(start - HOUR_MS).date === date) start -= HOUR_MS;
  let end = noon;
  while (viennaParts(end).date === date) end += HOUR_MS;
  // `start` ist die erste volle Stunde des Tages, `end` die erste des Folgetages.
  return Math.round((end - start) / HOUR_MS);
}

function min(values: number[]): number | null {
  return values.length ? Math.min(...values) : null;
}
function max(values: number[]): number | null {
  return values.length ? Math.max(...values) : null;
}
function sum(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}
function mean(values: number[]): number | null {
  const s = sum(values);
  return s === null ? null : s / values.length;
}

function pick(series: Series, key: keyof Series, idx: number[]): number[] {
  const out: number[] = [];
  for (const i of idx) {
    const v = series[key][i];
    if (typeof v === "number" && Number.isFinite(v)) out.push(v);
  }
  return out;
}

/**
 * Ordnet jeden stündlichen Wert einem Wiener Kalendertag zu und verdichtet pro Stadt.
 *
 * Jeder Zeitstempel ist das **Ende** einer Stunde („in der letzten Stunde“). Die Stunde
 * gehört zu dem Tag, in dem sie liegt – also zum Tag ihrer Mitte (Zeitstempel − 30 min).
 * Ein Wert mit Zeitstempel 00:00 Wiener Zeit gehört damit zum Vortag.
 */
export function aggregateForecast(data: ForecastData): AggregatedForecast {
  const times = data.timestamps.map((t) => Date.parse(t));
  if (times.some(Number.isNaN)) throw new Error("Ungültiger Zeitstempel in der Prognose.");

  const byDay = new Map<string, number[]>();
  times.forEach((t, i) => {
    const { date } = viennaParts(t - HOUR_MS / 2);
    const list = byDay.get(date) ?? [];
    list.push(i);
    byDay.set(date, list);
  });

  const days: DayFacts[] = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, idx]) => {
      const first = times[idx[0]];
      const last = times[idx[idx.length - 1]];
      const fromHour = viennaParts(first - HOUR_MS).hour;
      const endParts = viennaParts(last);
      const untilHour = endParts.date === date ? endParts.hour : 24;
      const hoursInDay = hoursInViennaDay(date);
      const contiguous = (last - first) / HOUR_MS + 1 === idx.length;
      const partial = !contiguous || idx.length < hoursInDay;

      const cities = data.cities.map(({ city, series }) => {
        const precip = sum(pick(series, "tp", idx));
        const snow = sum(pick(series, "sf", idx));
        const sun = sum(pick(series, "sund", idx));
        const gust = max(pick(series, "10fg", idx));
        return {
          city,
          tMin: min(pick(series, "2t", idx)),
          tMax: max(pick(series, "2t", idx)),
          precipMm: precip,
          snowMm: snow,
          sunHours: sun === null ? null : secondsToHours(sun),
          gustMaxKmh: gust === null ? null : msToKmh(gust),
          snowLineMinM: min(
            pick(
              series,
              "snowlmt",
              idx.filter((i) => (series.tp[i] ?? 0) > 0),
            ),
          ),
          cloudMeanPct: mean(pick(series, "tcc", idx)),
        };
      });

      return { date, hours: idx.length, hoursInDay, partial, fromHour, untilHour, cities };
    });

  return { referenceTime: data.referenceTime, days };
}

/** Hinweis für Teil-Tage, z. B. „Werte bis 16 Uhr“. Leer bei vollständigen Tagen. */
export function partialLabel(day: Pick<DayFacts, "partial" | "fromHour" | "untilHour">): string {
  if (!day.partial) return "";
  const from = day.fromHour > 0;
  const until = day.untilHour < 24;
  if (from && until) return `Werte von ${day.fromHour} bis ${day.untilHour} Uhr`;
  if (from) return `Werte ab ${day.fromHour} Uhr`;
  if (until) return `Werte bis ${day.untilHour} Uhr`;
  return "Unvollständige Werte";
}

/** Wochentag und Datum in Wiener Schreibweise, z. B. „Freitag, 11. Dezember“. */
export function formatDayLong(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("de-AT", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Zeitpunkt in Wiener Zeit, z. B. „11.12.2026, 04:00 Uhr“ (für den Datenstand). */
export function formatViennaDateTime(iso: string): string {
  const s = new Intl.DateTimeFormat("de-AT", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(Date.parse(iso)));
  return `${s} Uhr`;
}
