import type { CityDayFacts, DayFacts } from "./aggregate";
import { roundGust, roundPrecip, roundSnowLine, roundSun, roundTemp } from "./rounding";

/** Die gerundeten Werte einer Stadt – genau so, wie sie in der Faktentabelle stehen. */
export interface RoundedFacts {
  tMin: number | null;
  tMax: number | null;
  precip: number | null;
  snow: number | null;
  sun: number | null;
  gust: number | null;
  snowLine: number | null;
}

const r = <T extends number | null>(v: T, f: (n: number) => number) =>
  (v === null ? null : f(v)) as number | null;

export function roundFacts(c: CityDayFacts): RoundedFacts {
  const precip = r(c.precipMm, roundPrecip);
  return {
    tMin: r(c.tMin, roundTemp),
    tMax: r(c.tMax, roundTemp),
    precip,
    snow: r(c.snowMm, roundPrecip),
    sun: r(c.sunHours, roundSun),
    gust: r(c.gustMaxKmh, roundGust),
    // Ohne nennenswerten Niederschlag (gerundet 0 mm) keine Schneefallgrenze – sonst
    // stünde „0 mm“ neben einer Schneefallgrenze.
    snowLine: precip ? r(c.snowLineMinM, roundSnowLine) : null,
  };
}

/** Schwellen aus den Textregeln (gelten auch für den Claude-Prompt). */
export const STORM_KMH = 75;
/**
 * Ab dieser Tagessumme Schneefall (mm Wasserwert) heißt es „Schnee“ und darf in die
 * Schlagzeile. Darunter, aber > 0: nur „vereinzelt Schneeflocken“, ohne Menge.
 */
export const SNOW_MIN_MM = 1;

/**
 * Bewertende Temperaturwörter brauchen eine Grundlage in den Zahlen: „mild“ erst, wenn
 * irgendwo (im Absatz: in dieser Stadt) der Höchstwert mindestens so hoch ist,
 * „frühlingshaft“ entsprechend. Geprüft wird der ungerundete Höchstwert.
 */
export const MILD_MIN_C = 10;
export const SPRING_MIN_C = 15;

/**
 * Was der Text über eine Stadt sagen darf. Die Regeln aus CLAUDE.md sind Mindest-
 * bedingungen; wo der gerundete Wert 0 wäre, wird das Wort bewusst nicht verwendet,
 * damit Text und Tabelle nie widersprechen.
 */
export interface Conditions {
  /** Böe ≥ 75 km/h – ungerundet geprüft */
  storm: boolean;
  /** Schneefall ≥ SNOW_MIN_MM (ungerundet): „Schnee“, schlagzeilenfähig */
  snow: boolean;
  /** Schneefall > 0, aber unter SNOW_MIN_MM: nur „vereinzelt Schneeflocken“ */
  flurries: boolean;
  /** Niederschlag, gerundet > 0 mm */
  wet: boolean;
  /** Tiefstwert < 0 °C (ungerundet) und Niederschlag */
  icy: boolean;
  /** Tiefstwert < 0 °C (ungerundet) */
  frost: boolean;
}

export function conditions(c: CityDayFacts): Conditions {
  const f = roundFacts(c);
  const wet = (c.precipMm ?? 0) > 0 && (f.precip ?? 0) > 0;
  const frost = c.tMin !== null && c.tMin < 0;
  return {
    storm: c.gustMaxKmh !== null && c.gustMaxKmh >= STORM_KMH,
    snow: (c.snowMm ?? 0) >= SNOW_MIN_MM,
    flurries: (c.snowMm ?? 0) > 0 && (c.snowMm ?? 0) < SNOW_MIN_MM,
    wet,
    icy: frost && wet,
    frost,
  };
}

/**
 * Alle Zahlen, die ein Text über diesen Tag enthalten darf: die gerundeten Werte der
 * Faktentabelle, die Stunden eines Teil-Tages („Werte bis 16 Uhr“) und das Datum.
 */
export function allowedNumbers(day: DayFacts): number[] {
  const set = new Set<number>();
  for (const c of day.cities) {
    for (const v of Object.values(roundFacts(c))) if (v !== null) set.add(v);
  }
  if (day.partial) {
    if (day.fromHour > 0) set.add(day.fromHour);
    if (day.untilHour < 24) set.add(day.untilHour);
  }
  const [y, , d] = day.date.split("-").map(Number);
  set.add(d);
  set.add(y);
  for (const n of Object.values(derivedCounts(day))) set.add(n);
  return [...set].sort((a, b) => a - b);
}

/**
 * Abgeleitete Fakten: In wie vielen Landeshauptstädten gilt eine Bedingung?
 * Damit darf ein Text z. B. „Schnee in drei Landeshauptstädten“ schreiben.
 */
export function derivedCounts(day: DayFacts) {
  const ks = day.cities.map(conditions);
  const count = (pred: (k: Conditions) => boolean) => ks.filter(pred).length;
  return {
    total: day.cities.length,
    storm: count((k) => k.storm),
    snow: count((k) => k.snow),
    anySnowfall: count((k) => k.snow || k.flurries),
    wet: count((k) => k.wet),
    dry: count((k) => !k.wet),
    frost: count((k) => k.frost),
    icy: count((k) => k.icy),
  };
}
