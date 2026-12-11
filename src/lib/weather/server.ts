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
