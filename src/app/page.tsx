import { Suspense } from "react";
import { WeatherDesk } from "@/components/WeatherDesk";
import { aggregateForecast, formatViennaDateTime } from "@/lib/weather/aggregate";
import { getForecast } from "@/lib/weather/server";

async function Desk() {
  let result: Awaited<ReturnType<typeof getForecast>>;
  try {
    result = await getForecast();
  } catch {
    return (
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-bold">Wetter-Automat</h1>
        <p role="alert" className="mt-6 rounded-md border border-red-700 bg-red-50 p-4 text-red-900 dark:bg-red-950 dark:text-red-100">
          Die Prognose von GeoSphere Austria ist gerade nicht erreichbar. Bitte lade die Seite in ein
          paar Minuten neu.
        </p>
      </main>
    );
  }
  const { days, referenceTime } = aggregateForecast(result.data);
  return <WeatherDesk days={days} dataStand={formatViennaDateTime(referenceTime)} />;
}

export default function Home() {
  return (
    <>
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            <h1 className="text-2xl font-bold">Wetter-Automat</h1>
            <p className="mt-6" role="status">Prognose wird geladen …</p>
          </main>
        }
      >
        <Desk />
      </Suspense>
      <footer className="border-t border-zinc-300 px-4 py-4 text-sm text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
        <div className="mx-auto max-w-6xl">
          Datenquelle: GeoSphere Austria -{" "}
          <a className="underline" href="https://data.hub.geosphere.at">https://data.hub.geosphere.at</a>
          {" "}· Lizenz{" "}
          <a className="underline" href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>
          {" "}· Prognosemodell C-LAEF AlpeAdria, Werte zu Tagesfakten verdichtet und gerundet.
        </div>
      </footer>
    </>
  );
}
