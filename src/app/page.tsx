import { Suspense } from "react";
import {
  aggregateForecast,
  formatDayLong,
  formatViennaDateTime,
  partialLabel,
} from "@/lib/weather/aggregate";
import { fmt } from "@/lib/weather/rounding";
import { getForecast } from "@/lib/weather/server";

// Phase 1: schlichte Ansicht der verdichteten Fakten. Das Wetter-Desk folgt in Phase 2–4.

const dash = "–";

async function FactsTables() {
  let result: Awaited<ReturnType<typeof getForecast>>;
  try {
    result = await getForecast();
  } catch {
    return (
      <p role="alert" className="rounded border border-red-600 p-4 text-red-700 dark:text-red-300">
        Die Prognose von GeoSphere Austria ist gerade nicht erreichbar. Bitte in ein paar Minuten
        neu laden.
      </p>
    );
  }
  const { days, referenceTime } = aggregateForecast(result.data);

  return (
    <>
      <p className="text-sm">
        Datenstand: Modelllauf {formatViennaDateTime(referenceTime)} (Wiener Zeit)
      </p>
      {days.map((day) => (
        <section key={day.date} className="mt-8" aria-labelledby={`tag-${day.date}`}>
          <h2 id={`tag-${day.date}`} className="text-lg font-semibold">
            {formatDayLong(day.date)}
            {day.partial && (
              <span className="ml-2 text-sm font-normal">({partialLabel(day)})</span>
            )}
          </h2>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th scope="col" className="py-1 pr-3">Bundesland</th>
                  <th scope="col" className="py-1 pr-3">Stadt</th>
                  <th scope="col" className="py-1 pr-3 text-right">Tief</th>
                  <th scope="col" className="py-1 pr-3 text-right">Hoch</th>
                  <th scope="col" className="py-1 pr-3 text-right">Niederschlag</th>
                  <th scope="col" className="py-1 pr-3 text-right">Schnee</th>
                  <th scope="col" className="py-1 pr-3 text-right">Sonne</th>
                  <th scope="col" className="py-1 pr-3 text-right">Böen</th>
                  <th scope="col" className="py-1 text-right">Schneefallgrenze</th>
                </tr>
              </thead>
              <tbody>
                {day.cities.map((c) => (
                  <tr key={c.city.id} className="border-b border-black/10 dark:border-white/15">
                    <th scope="row" className="py-1 pr-3 text-left font-normal">{c.city.state}</th>
                    <td className="py-1 pr-3">{c.city.name}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.tMin === null ? dash : fmt.temp(c.tMin)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.tMax === null ? dash : fmt.temp(c.tMax)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.precipMm === null ? dash : fmt.precip(c.precipMm)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.snowMm === null ? dash : fmt.precip(c.snowMm)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.sunHours === null ? dash : fmt.sun(c.sunHours)}</td>
                    <td className="py-1 pr-3 text-right tabular-nums">{c.gustMaxKmh === null ? dash : fmt.gust(c.gustMaxKmh)}</td>
                    <td className="py-1 text-right tabular-nums">{c.snowLineMinM === null ? dash : fmt.snowLine(c.snowLineMinM)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 p-4 sm:p-8">
      <h1 className="text-2xl font-bold">Wetter-Automat</h1>
      <p className="mt-1 font-semibold">Entwurf – vor Veröffentlichung prüfen</p>
      <div className="mt-6">
        <Suspense fallback={<p>Prognose wird geladen …</p>}>
          <FactsTables />
        </Suspense>
      </div>
      <footer className="mt-10 border-t pt-4 text-sm">
        Datenquelle: GeoSphere Austria -{" "}
        <a className="underline" href="https://data.hub.geosphere.at">https://data.hub.geosphere.at</a>
        {" "}· Lizenz{" "}
        <a className="underline" href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>
        {" "}· Werte zu Tagesfakten verdichtet und gerundet.
      </footer>
    </main>
  );
}
