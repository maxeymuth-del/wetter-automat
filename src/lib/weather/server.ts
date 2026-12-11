import { cacheLife } from "next/cache";
import { fetchForecast, type ForecastData } from "./fetchForecast";

/**
 * Prognose für alle neun Städte, 30 Minuten im Next.js-Cache.
 * Fehler werden geworfen (und damit nicht gecacht); der Aufrufer zeigt eine Meldung.
 * Solange ein älterer Eintrag existiert, liefert Next.js ihn weiter aus, während im
 * Hintergrund neu geladen wird.
 */
export async function getForecast(): Promise<{ data: ForecastData; fetchedAt: string }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 1800, expire: 86_400 });
  const data = await fetchForecast();
  return { data, fetchedAt: new Date().toISOString() };
}

export interface LoadedForecast {
  data: ForecastData;
  fetchedAt: string;
  /** true = GeoSphere gerade nicht erreichbar, es sind die letzten gespeicherten Daten */
  stale: boolean;
}

// Letzter erfolgreicher Abruf dieser Server-Instanz – Rückfall, falls GeoSphere ausfällt.
let lastGood: { data: ForecastData; fetchedAt: string } | null = null;

/**
 * Wie getForecast, aber bei einem Ausfall mit den zuletzt geladenen Daten (stale: true).
 * Gibt es noch keine, wird der Fehler weitergereicht.
 */
export async function loadForecast(): Promise<LoadedForecast> {
  try {
    const fresh = await getForecast();
    lastGood = fresh;
    return { ...fresh, stale: false };
  } catch (e) {
    if (lastGood) return { ...lastGood, stale: true };
    throw e;
  }
}
