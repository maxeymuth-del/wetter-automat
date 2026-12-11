import type { CityDayFacts, DayFacts } from "../weather/aggregate";
import { NUMBER_WORDS } from "./numberCheck";
import { conditions, roundFacts, type RoundedFacts } from "../weather/facts";
import { formatNumber, formatPrecip } from "../weather/rounding";

/**
 * Regelbasierter Entwurf: schreibt aus den Fakten eines Tages eine komplette Meldung.
 * Deterministisch, ohne KI. Verwendet ausschließlich gerundete Werte der Faktentabelle,
 * damit der Zahlen-Abgleich immer besteht.
 */

export const PUSH_MAX = 110;
export const SOCIAL_MAX = 200;

export type DraftFormat = "article" | "push" | "social";

export interface Draft {
  headline: string;
  lead: string;
  paragraphs: { state: string; city: string; text: string }[];
  push: string;
  social: string;
}

/** Wie der Tag im Text heißt: „heute“, „morgen“ oder „am Sonntag“. */
export interface DayWords {
  /** klein, im Satz: „morgen“, „am Sonntag“ */
  inline: string;
  /** groß, am Satzanfang: „Morgen“, „Am Sonntag“ */
  start: string;
}

const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

export function weekdayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** `offset`: 0 = heute, 1 = morgen, sonst Wochentag. `null` = unbekannt → Wochentag. */
export function dayWords(date: string, offset: number | null): DayWords {
  if (offset === 0) return { inline: "heute", start: "Heute" };
  if (offset === 1) return { inline: "morgen", start: "Morgen" };
  const wd = weekdayOf(date);
  return { inline: `am ${wd}`, start: `Am ${wd}` };
}

/** Temperatur im Fließtext: „minus 3“, „8“. */
function deg(v: number): string {
  return v < 0 ? `minus ${formatNumber(-v)}` : formatNumber(v);
}
function mm(v: number): string {
  return `${formatPrecip(v)} mm`;
}
function hours(v: number): string {
  return v === 1 ? "1 Stunde" : `${formatNumber(v)} Stunden`;
}
function kmh(v: number): string {
  return `${formatNumber(v)} km/h`;
}

const COUNT_WORDS = Object.fromEntries(Object.entries(NUMBER_WORDS).map(([w, n]) => [n, w]));
/** „drei“ statt „3“ für Anzahlen bis zwölf. */
function countWord(n: number): string {
  return COUNT_WORDS[n] ?? formatNumber(n);
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
}

interface Entry {
  c: CityDayFacts;
  f: RoundedFacts;
  k: ReturnType<typeof conditions>;
}

function best(entries: Entry[], pick: (e: Entry) => number | null, dir: 1 | -1): Entry | null {
  let out: Entry | null = null;
  for (const e of entries) {
    const v = pick(e);
    if (v === null) continue;
    const cur = out ? pick(out) : null;
    if (cur === null || (dir === 1 ? v > cur : v < cur)) out = e;
  }
  return out;
}

function headline(entries: Entry[], w: DayWords): string {
  const storm = best(entries.filter((e) => e.k.storm), (e) => e.f.gust, 1);
  if (storm) return `Sturmböen bis ${kmh(storm.f.gust!)} – so wird das Wetter ${w.inline}`;

  const highs = entries.map((e) => e.f.tMax).filter((v): v is number => v !== null);
  const range = highs.length
    ? Math.min(...highs) === Math.max(...highs)
      ? `Höchstwerte um ${deg(Math.max(...highs))} Grad`
      : `Höchstwerte ${deg(Math.min(...highs))} bis ${deg(Math.max(...highs))} Grad`
    : "";

  const snow = entries.filter((e) => e.k.snow);
  if (snow.length && range) {
    const where =
      snow.length === 1 ? snow[0].c.city.name : `${countWord(snow.length)} Landeshauptstädten`;
    return `${w.start} Schnee in ${where} – ${range}`;
  }

  const wet = best(entries.filter((e) => e.k.wet), (e) => e.f.precip, 1);
  if (wet && (wet.f.precip ?? 0) >= 5) {
    const what = (wet.c.snowMm ?? 0) > 0 ? "Niederschlag" : "Regen";
    return `Bis zu ${mm(wet.f.precip!)} ${what} in ${wet.c.city.name} – das Wetter ${w.inline}`;
  }

  const cold = best(entries, (e) => e.f.tMin, -1);
  const warm = best(entries, (e) => e.f.tMax, 1);
  if (cold && cold.f.tMin! < 0 && warm) {
    return `${w.start} Frost bis ${deg(cold.f.tMin!)} Grad, Höchstwerte bis ${deg(warm.f.tMax!)} Grad`;
  }
  if (warm) return `Bis zu ${deg(warm.f.tMax!)} Grad: So wird das Wetter ${w.inline}`;
  return `Das Wetter ${w.inline} in den Bundesländern`;
}

function partialSentence(day: DayFacts): string {
  if (!day.partial) return "";
  const from = day.fromHour > 0;
  const until = day.untilHour < 24;
  if (from && until) return ` Die Prognose umfasst die Zeit von ${day.fromHour} bis ${day.untilHour} Uhr.`;
  if (from) return ` Die Werte gelten ab ${day.fromHour} Uhr.`;
  if (until) return ` Die Prognose reicht bis ${day.untilHour} Uhr.`;
  return "";
}

function lead(entries: Entry[], day: DayFacts, w: DayWords): string {
  const parts: string[] = [];
  const highs = entries.map((e) => e.f.tMax).filter((v): v is number => v !== null);
  if (highs.length) {
    const lo = Math.min(...highs);
    const hi = Math.max(...highs);
    parts.push(
      lo === hi
        ? `${w.start} erreichen die Landeshauptstädte Höchstwerte um ${deg(hi)} Grad.`
        : `${w.start} liegen die Höchstwerte in den Landeshauptstädten zwischen ${deg(lo)} und ${deg(hi)} Grad.`,
    );
  }
  const storm = entries.filter((e) => e.k.storm);
  if (storm.length) {
    const top = best(storm, (e) => e.f.gust, 1)!;
    parts.push(`In ${top.c.city.name} sind Sturmböen bis ${kmh(top.f.gust!)} möglich.`);
  }
  const snow = entries.filter((e) => e.k.snow);
  const wet = entries.filter((e) => e.k.wet);
  const flurries = entries.filter((e) => e.k.flurries);
  if (snow.length) {
    parts.push(`Schnee fällt in ${listNames(snow.map((e) => e.c.city.name))}.`);
  } else if (wet.length) {
    const top = best(wet, (e) => e.f.precip, 1)!;
    parts.push(`Am meisten Niederschlag gibt es in ${top.c.city.name} mit ${mm(top.f.precip!)}.`);
  } else {
    parts.push("Es bleibt überall trocken.");
  }
  if (flurries.length) {
    parts.push(`Vereinzelt Schneeflocken gibt es in ${listNames(flurries.map((e) => e.c.city.name))}.`);
  }
  const sunny = best(entries, (e) => e.f.sun, 1);
  if (sunny && (sunny.f.sun ?? 0) >= 2) {
    parts.push(`Die meiste Sonne bekommt ${sunny.c.city.name} mit ${hours(sunny.f.sun!)}.`);
  } else {
    parts.push("Die Sonne macht sich überall rar.");
  }
  const icy = entries.filter((e) => e.k.icy);
  if (icy.length) {
    parts.push(`Bei Minusgraden und Niederschlag kann es in ${listNames(icy.map((e) => e.c.city.name))} glatt werden.`);
  }
  return parts.join(" ") + partialSentence(day);
}

function tempSentence(e: Entry, variant: number): string {
  const { tMin, tMax } = e.f;
  const name = e.c.city.name;
  if (tMin === null || tMax === null) return `Für ${name} fehlen Temperaturwerte.`;
  if (tMin === tMax) return `In ${name} bleibt es den ganzen Tag bei ${deg(tMax)} Grad.`;
  switch (variant % 3) {
    case 0:
      return `In ${name} hat es zwischen ${deg(tMin)} und ${deg(tMax)} Grad.`;
    case 1:
      return `Das Thermometer zeigt in ${name} ${deg(tMin)} bis ${deg(tMax)} Grad.`;
    default:
      return `${name} kommt auf höchstens ${deg(tMax)} Grad, der Tiefstwert liegt bei ${deg(tMin)} Grad.`;
  }
}

function precipSentence(e: Entry, variant: number): string {
  const { precip, snow, snowLine } = e.f;
  if (e.k.snow) {
    let s = `Es schneit, die Schneemenge entspricht ${mm(snow!)} Wasser.`;
    if (snowLine !== null) {
      s +=
        snowLine === 0
          ? " Zeitweise kann der Schnee bis zum Boden fallen."
          : ` Die Schneefallgrenze liegt zeitweise rund ${formatNumber(snowLine)} m über Grund.`;
    }
    return s;
  }
  const flakes = e.k.flurries ? " Vereinzelt sind Schneeflocken dabei." : "";
  if (e.k.wet) {
    const what = (e.c.snowMm ?? 0) > 0 ? "Niederschlag" : "Regen";
    if (precip! < 1) return `Nur ${mm(precip!)} ${what} sind zu erwarten.${flakes}`;
    return variant % 2 === 0
      ? `Insgesamt ${precip === 1 ? "fällt" : "fallen"} ${mm(precip!)} ${what}.${flakes}`
      : `Mit ${mm(precip!)} ${what} solltest du einen Schirm einpacken.${flakes}`;
  }
  if (e.k.flurries) return "Bis auf vereinzelte Schneeflocken bleibt es trocken.";
  return variant % 2 === 0 ? "Es bleibt trocken." : "Regen ist nicht in Sicht.";
}

function sunSentence(e: Entry, variant: number): string {
  const sun = e.f.sun;
  if (sun === null) return "";
  if (sun === 0) return variant % 2 === 0 ? "Die Sonne zeigt sich kaum." : "Sonnenschein gibt es kaum.";
  return variant % 2 === 0
    ? `Die Sonne scheint ${hours(sun)}.`
    : `Du kannst dich auf ${hours(sun)} Sonne freuen.`;
}

function windSentence(e: Entry): string {
  const g = e.f.gust;
  if (g === null) return "";
  if (e.k.storm) return `Achtung, Sturm: Böen bis ${kmh(g)}.`;
  if (g >= 50) return `Der Wind frischt auf, Böen bis ${kmh(g)}.`;
  return "";
}

function paragraph(e: Entry, variant: number): string {
  const parts = [
    tempSentence(e, variant),
    precipSentence(e, variant),
    sunSentence(e, variant),
    windSentence(e),
    e.k.icy ? "Vorsicht, es kann glatt werden." : "",
  ];
  return parts.filter(Boolean).join(" ");
}

function fit(candidates: string[], max: number): string {
  for (const c of candidates) if (c.length <= max) return c;
  const last = candidates[candidates.length - 1];
  const cut = last.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), 1))}…`;
}

export function generateRuleDraft(day: DayFacts, w: DayWords): Draft {
  const entries: Entry[] = day.cities.map((c) => ({ c, f: roundFacts(c), k: conditions(c) }));
  const dayNum = Number(day.date.slice(8, 10));
  const head = headline(entries, w);
  const leadText = lead(entries, day, w);
  const paragraphs = entries.map((e, i) => ({
    state: e.c.city.state,
    city: e.c.city.name,
    text: paragraph(e, i + dayNum),
  }));

  const highs = entries.map((e) => e.f.tMax).filter((v): v is number => v !== null);
  const range =
    highs.length > 0
      ? `Höchstwerte ${deg(Math.min(...highs))} bis ${deg(Math.max(...highs))} Grad.`
      : "";
  const extra = head.includes("Höchstwerte") ? "" : range;
  const push = fit([`${head}. ${extra}`.trim(), `${head}.`, head], PUSH_MAX);
  // Social: Schlagzeile, Spannweite, dann so viele weitere Lead-Sätze wie Platz ist.
  const rest = leadText.split(/(?<=\.)\s/).slice(1);
  const socialCandidates: string[] = [];
  for (let k = rest.length; k >= 0; k--) {
    socialCandidates.push([`${head}.`, extra, ...rest.slice(0, k), "#Wetter #Österreich"].filter(Boolean).join(" "));
  }
  socialCandidates.push(`${head}.`);
  const social = fit(socialCandidates, SOCIAL_MAX);
  return { headline: head, lead: leadText, paragraphs, push, social };
}

/** Der Text, der im Editor landet. */
export function draftToText(d: Draft, format: DraftFormat): string {
  if (format === "push") return d.push;
  if (format === "social") return d.social;
  return [d.headline, d.lead, ...d.paragraphs.map((p) => `${p.state}\n${p.text}`)].join("\n\n");
}
