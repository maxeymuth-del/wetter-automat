import { formatDayLong, partialLabel, type DayFacts } from "@/lib/weather/aggregate";
import { derivedCounts, roundFacts, SNOW_MIN_MM } from "@/lib/weather/facts";
import { formatNumber, formatPrecip } from "@/lib/weather/rounding";

const DASH = "–";

function cell(v: number | null, render: (n: number) => string) {
  return v === null ? DASH : render(v);
}

/** Faktentabelle eines Tages – mit genau den gerundeten Werten, die im Text stehen dürfen. */
export function FactsTable({ day }: { day: DayFacts }) {
  const partial = partialLabel(day);
  const n = derivedCounts(day);
  return (
    <div className="overflow-x-auto rounded-lg border border-zinc-300 dark:border-zinc-700">
      <table className="w-full min-w-[720px] border-collapse text-sm">
        <caption className="px-4 pt-3 pb-2 text-left">
          <span className="font-semibold">Faktentabelle {formatDayLong(day.date)}</span>
          {partial && <span className="ml-2 text-zinc-600 dark:text-zinc-400">({partial})</span>}
        </caption>
        <thead>
          <tr className="border-y border-zinc-300 bg-zinc-100 text-left dark:border-zinc-700 dark:bg-zinc-900">
            <th scope="col" className="px-4 py-2">Bundesland</th>
            <th scope="col" className="px-2 py-2 text-right">Tief</th>
            <th scope="col" className="px-2 py-2 text-right">Hoch</th>
            <th scope="col" className="px-2 py-2 text-right">Niederschlag</th>
            <th scope="col" className="px-2 py-2 text-right">davon Schnee²</th>
            <th scope="col" className="px-2 py-2 text-right">Sonne</th>
            <th scope="col" className="px-2 py-2 text-right">Böen</th>
            <th scope="col" className="px-4 py-2 text-right">Schneefallgrenze¹</th>
          </tr>
        </thead>
        <tbody>
          {day.cities.map((c) => {
            const f = roundFacts(c);
            return (
              <tr key={c.city.id} className="border-b border-zinc-200 last:border-b-0 dark:border-zinc-800">
                <th scope="row" className="px-4 py-2 text-left font-normal">
                  <span className="font-medium">{c.city.state}</span>
                  <span className="block text-xs text-zinc-600 dark:text-zinc-400">{c.city.name}</span>
                </th>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.tMin, (v) => `${formatNumber(v)} °C`)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.tMax, (v) => `${formatNumber(v)} °C`)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.precip, (v) => `${formatPrecip(v)} mm`)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.snow, (v) => `${formatPrecip(v)} mm`)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.sun, (v) => `${formatNumber(v)} h`)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{cell(f.gust, (v) => `${formatNumber(v)} km/h`)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{cell(f.snowLine, (v) => `${formatNumber(v)} m`)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="border-t border-zinc-300 px-4 py-2 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
        Werte je Landeshauptstadt, gerundet: Temperatur auf ganze Grad, Niederschlag auf 1 mm (darunter
        0,1 mm), Sonne auf ganze Stunden, Böen auf 5 km/h, Schneefallgrenze auf 100 m. ¹ Höhe über
        Grund, nur aus Stunden mit Niederschlag; „–“ = kein Niederschlag. ² Schneefall als
        Wasserwert (mm), nicht Schneehöhe; „Schnee“ im Text ab {SNOW_MIN_MM} mm.
      </p>
      <p className="border-t border-zinc-300 px-4 py-2 text-xs text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
        <span className="font-semibold">Abgeleitet (Anzahl Landeshauptstädte):</span> Niederschlag {n.wet} ·
        trocken {n.dry} · Schnee ab {SNOW_MIN_MM} mm {n.snow} · Schneefall überhaupt {n.anySnowfall} ·
        Sturm {n.storm} · Frost {n.frost} · Glättegefahr {n.icy}
      </p>
    </div>
  );
}
