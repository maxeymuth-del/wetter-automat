import { Suspense } from "react";
import { connection } from "next/server";
import { WeatherDesk } from "@/components/WeatherDesk";
import { aggregateForecast, formatViennaDateTime } from "@/lib/weather/aggregate";
import { loadForecast } from "@/lib/weather/server";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <aside aria-label="Hinweis" className="border-b border-warn-line bg-warn-bg px-4 py-2 text-sm font-semibold text-warn-ink sm:px-6">
        Entwurf – vor Veröffentlichung prüfen
      </aside>
      <main id="entwurf" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">Wetter-Automat</h1>
        {children}
      </main>
    </>
  );
}

async function Desk() {
  let result: Awaited<ReturnType<typeof loadForecast>>;
  try {
    result = await loadForecast();
  } catch {
    // Fehlerzustand nie in die statische Seite backen (Build oder Revalidierung bei langsamer
    // GeoSphere-API): Prerendering stoppt hier, die Meldung entsteht erst pro Anfrage.
    await connection();
    return (
      <Shell>
        <p role="alert" className="mt-6 rounded-md border border-bad bg-bad-bg p-4 text-ink">
          <strong className="text-bad">Keine Daten: </strong>
          Die Prognose von GeoSphere Austria ist gerade nicht erreichbar. Bitte lade die Seite in ein
          paar Minuten neu.
        </p>
      </Shell>
    );
  }
  const { days, referenceTime } = aggregateForecast(result.data);
  return (
    <WeatherDesk
      days={days}
      dataStand={formatViennaDateTime(referenceTime)}
      referenceTime={referenceTime}
      stale={result.stale}
    />
  );
}

export default function Home() {
  return (
    <>
      <Suspense
        fallback={
          <Shell>
            <p className="mt-6 text-muted" role="status">
              Prognose wird geladen …
            </p>
          </Shell>
        }
      >
        <Desk />
      </Suspense>
      <footer className="border-t border-line bg-surface px-4 py-4 text-sm text-muted sm:px-6">
        <div className="mx-auto max-w-7xl space-y-1">
          <p>
            Datenquelle: GeoSphere Austria -{" "}
            <a className="text-ink underline underline-offset-2" href="https://data.hub.geosphere.at">
              https://data.hub.geosphere.at
            </a>{" "}
            · Lizenz{" "}
            <a className="text-ink underline underline-offset-2" href="https://creativecommons.org/licenses/by/4.0/deed.de">
              CC BY 4.0
            </a>{" "}
            · Prognosemodell C-LAEF AlpeAdria, Werte zu Tagesfakten verdichtet und gerundet.
          </p>
          <p>
            Karte: Made with{" "}
            <a className="text-ink underline underline-offset-2" href="https://www.naturalearthdata.com">
              Natural Earth
            </a>{" "}
            (Public Domain), vereinfacht.
          </p>
        </div>
      </footer>
    </>
  );
}
