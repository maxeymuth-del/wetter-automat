import type { CityDayFacts, DayFacts } from "../weather/aggregate";
import { conditions, SNOW_MIN_MM, STORM_KMH, type Conditions } from "../weather/facts";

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
  allowed: (k: Conditions) => boolean;
  why: string;
}

const RULES: Rule[] = [
  {
    label: "Sturm",
    pattern: /sturm/i,
    allowed: (k) => k.storm,
    why: `keine Böen ab ${STORM_KMH} km/h`,
  },
  {
    label: "Glätte",
    pattern: /glätte|glatt/i,
    allowed: (k) => k.icy,
    why: "keine Minusgrade mit Niederschlag",
  },
  {
    label: "Schnee",
    pattern: /schnee(?!flocke)/i,
    allowed: (k) => k.snow,
    why: `weniger als ${SNOW_MIN_MM} mm Schneefall – höchstens „vereinzelt Schneeflocken“`,
  },
  {
    label: "Schneeflocken",
    pattern: /schneeflocke/i,
    allowed: (k) => k.snow || k.flurries,
    why: "kein Schneefall in den Daten",
  },
];

function check(text: string, ks: Conditions[], where: string): string[] {
  const out: string[] = [];
  for (const r of RULES) {
    if (r.pattern.test(text) && !ks.some(r.allowed)) {
      out.push(`${where}: „${r.label}“ passt nicht zu den Fakten (${r.why}).`);
    }
  }
  return out;
}

export function wordRuleWarnings(text: string, day: DayFacts): string[] {
  const all = day.cities.map(conditions);
  const byState = new Map<string, CityDayFacts>(day.cities.map((c) => [c.city.state, c]));
  const general: string[] = [];
  const warnings: string[] = [];

  for (const block of text.split(/\n\s*\n/)) {
    const [first, ...rest] = block.split("\n");
    const city = byState.get(first.trim());
    if (city && rest.length) {
      warnings.push(...check(rest.join("\n"), [conditions(city)], `Absatz ${city.city.state}`));
    } else {
      general.push(block);
    }
  }
  return [...check(general.join("\n"), all, "Gesamttext"), ...warnings];
}
