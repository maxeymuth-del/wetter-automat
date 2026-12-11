import type { DayFacts } from "../weather/aggregate";
import { derivedCounts, SNOW_MIN_MM, STORM_KMH } from "../weather/facts";

/**
 * Prüft die Wortregeln für den ganzen Tag: Ein Wort, das laut Fakten in KEINER
 * Landeshauptstadt passt, wird gemeldet. (Feinere Prüfung pro Absatz macht der Mensch.)
 */
export function wordRuleWarnings(text: string, day: DayFacts): string[] {
  const n = derivedCounts(day);
  const warnings: string[] = [];
  if (n.storm === 0 && /sturm/i.test(text)) {
    warnings.push(`„Sturm“ steht im Text, aber nirgends gibt es Böen ab ${STORM_KMH} km/h.`);
  }
  if (n.icy === 0 && /glätte|glatt/i.test(text)) {
    warnings.push("„Glätte“ steht im Text, aber nirgends gibt es Minusgrade mit Niederschlag.");
  }
  if (n.anySnowfall === 0 && /schnee/i.test(text)) {
    warnings.push("Schnee wird erwähnt, aber die Daten melden keinen Schneefall.");
  } else if (n.snow === 0 && /schnee(?!flocke)/i.test(text)) {
    warnings.push(`Schnee wird erwähnt, aber nirgends fällt mindestens ${SNOW_MIN_MM} mm – höchstens „vereinzelt Schneeflocken“.`);
  }
  return warnings;
}
