import type { CityDayFacts, DayFacts } from "../weather/aggregate";
import { conditions, MILD_MIN_C, SNOW_MIN_MM, SPRING_MIN_C, STORM_KMH } from "../weather/facts";

/**
 * Wortregel-Check. Im Absatz eines Bundeslands gelten die Fakten DIESER
 * Landeshauptstadt; in Schlagzeile, Lead, Push und Social genügt es, wenn mindestens
 * eine Stadt das Wort hergibt.
 *
 * Absätze erkennt der Check am Artikel-Format: ein Block (durch Leerzeile getrennt),
 * dessen erste Zeile genau ein Bundesland ist.
 */

interface Rule {
  label: string;
  pattern: RegExp;
  allowed: (c: CityDayFacts) => boolean;
  why: string;
}

const atLeast = (c: CityDayFacts, min: number) => c.tMax !== null && c.tMax >= min;

const RULES: Rule[] = [
  {
    label: "Sturm",
    pattern: /st[uü]rm/i,
    allowed: (c) => conditions(c).storm,
    why: `keine Böen ab ${STORM_KMH} km/h`,
  },
  {
    label: "Glätte",
    pattern: /glätte|glatt/i,
    allowed: (c) => conditions(c).icy,
    why: "keine Minusgrade mit Niederschlag",
  },
  {
    label: "Schnee",
    pattern: /schnee(?!flocke)/i,
    allowed: (c) => conditions(c).snow,
    why: `weniger als ${SNOW_MIN_MM} mm Schneefall – höchstens „vereinzelt Schneeflocken“`,
  },
  {
    label: "Schneeflocken",
    pattern: /schneeflocke/i,
    allowed: (c) => conditions(c).snow || conditions(c).flurries,
    why: "kein Schneefall in den Daten",
  },
  {
    label: "mild",
    pattern: /\bmild/i,
    allowed: (c) => atLeast(c, MILD_MIN_C),
    why: `Höchstwert unter ${MILD_MIN_C} Grad`,
  },
  {
    label: "frühlingshaft",
    pattern: /frühling/i,
    allowed: (c) => atLeast(c, SPRING_MIN_C),
    why: `Höchstwert unter ${SPRING_MIN_C} Grad`,
  },
  {
    label: "Tageszeit",
    pattern: /in der früh|am (frühen )?morgen\b|am vormittag|am nachmittag|am abend|in der nacht|nachts\b|kälteste nacht/i,
    allowed: () => false,
    why: "die Fakten enthalten keine Uhrzeit für Tiefst- und Höchstwerte",
  },
];

function check(text: string, cities: CityDayFacts[], where: string): string[] {
  const out: string[] = [];
  for (const r of RULES) {
    if (r.pattern.test(text) && !cities.some(r.allowed)) {
      out.push(`${where}: „${r.label}“ passt nicht zu den Fakten (${r.why}).`);
    }
  }
  return out;
}

export function wordRuleWarnings(text: string, day: DayFacts): string[] {
  const byState = new Map<string, CityDayFacts>(day.cities.map((c) => [c.city.state, c]));
  const general: string[] = [];
  const warnings: string[] = [];

  for (const block of text.split(/\n\s*\n/)) {
    const [first, ...rest] = block.split("\n");
    const city = byState.get(first.trim());
    if (city && rest.length) {
      warnings.push(...check(rest.join("\n"), [city], `Absatz ${city.city.state}`));
    } else {
      general.push(block);
    }
  }
  return [...check(general.join("\n"), day.cities, "Gesamttext"), ...warnings];
}
