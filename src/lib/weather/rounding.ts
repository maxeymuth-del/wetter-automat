/**
 * Umrechnungen, Rundungsregeln und Zahlenformat (österreichisch: Dezimalkomma,
 * Tausenderpunkt). Die Rundungsregeln sind die Grundlage für den Zahlen-Abgleich:
 * Nur Zahlen, die so gerundet in der Faktentabelle stehen, dürfen im Text vorkommen.
 */

/** m/s → km/h */
export function msToKmh(ms: number): number {
  return ms * 3.6;
}

/** Sekunden → Stunden */
export function secondsToHours(s: number): number {
  return s / 3600;
}

/** Vermeidet „-0“ in der Anzeige. */
function noNegZero(v: number): number {
  return Object.is(v, -0) ? 0 : v;
}

function roundTo(v: number, step: number): number {
  return noNegZero(Math.round(v / step) * step);
}

/** Temperatur: ganze Grad. */
export function roundTemp(c: number): number {
  return roundTo(c, 1);
}

/** Niederschlag und Schnee: auf 1 mm, unter 1 mm mit einer Kommastelle. */
export function roundPrecip(mm: number): number {
  if (mm < 0.95) return noNegZero(Math.round(mm * 10) / 10);
  return roundTo(mm, 1);
}

/** Sonnenstunden: ganze Stunden. */
export function roundSun(h: number): number {
  return roundTo(h, 1);
}

/** Böen: auf 5 km/h. */
export function roundGust(kmh: number): number {
  return roundTo(kmh, 5);
}

/** Schneefallgrenze: auf 100 m. */
export function roundSnowLine(m: number): number {
  return roundTo(m, 100);
}

/**
 * Formatiert eine Zahl österreichisch: Dezimalkomma, Tausenderpunkt ab 1.000,
 * Minus als „-“. Bewusst ohne Intl, damit das Ergebnis auf jedem System gleich ist
 * (ICU setzt für de-AT je nach Version ein schmales Leerzeichen als Tausendertrenner).
 */
export function formatNumber(v: number, decimals = 0): string {
  const fixed = Math.abs(v).toFixed(decimals);
  const [int, frac] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const isZero = Number(fixed) === 0;
  const sign = v < 0 && !isZero ? "-" : "";
  return sign + grouped + (frac ? `,${frac}` : "");
}

/** Niederschlag mit passender Kommastelle formatieren (bereits gerundet übergeben). */
export function formatPrecip(mm: number): string {
  return mm < 1 && mm > 0 ? formatNumber(mm, 1) : formatNumber(mm, 0);
}

export const fmt = {
  temp: (c: number) => `${formatNumber(roundTemp(c))} °C`,
  precip: (mm: number) => `${formatPrecip(roundPrecip(mm))} mm`,
  sun: (h: number) => `${formatNumber(roundSun(h))} h`,
  gust: (kmh: number) => `${formatNumber(roundGust(kmh))} km/h`,
  snowLine: (m: number) => `${formatNumber(roundSnowLine(m))} m`,
};
