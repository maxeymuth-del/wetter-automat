import { formatDayLong, partialLabel, type DayFacts } from "@/lib/weather/aggregate";
import { derivedCounts, roundFacts, SNOW_MIN_MM, type RoundedFacts } from "@/lib/weather/facts";
import { formatNumber, formatPrecip } from "@/lib/weather/rounding";

const DASH = "–";

function cell(v: number | null, render: (n: number) => string) {
  return v === null ? DASH : render(v);
}

const COLUMNS: { label: string; short: string; value: (f: RoundedFacts) => string }[] = [
  { label: "Tief", short: "Tief", value: (f) => cell(f.tMin, (v) => `${formatNumber(v)} °C`) },
  { label: "Hoch", short: "Hoch", value: (f) => cell(f.tMax, (v) => `${formatNumber(v)} °C`) },
  { label: "Niederschlag", short: "Niederschlag", value: (f) => cell(f.precip, (v) => `${formatPrecip(v)} mm`) },
  { label: "davon Schnee²", short: "Schnee²", value: (f) => cell(f.snow, (v) => `${formatPrecip(v)} mm`) },
  { label: "Sonne", short: "Sonne", value: (f) => cell(f.sun, (v) => `${formatNumber(v)} h`) },
  { label: "Böen", short: "Böen", value: (f) => cell(f.gust, (v) => `${formatNumber(v)} km/h`) },
  { label: "Schneefallgrenze¹", short: "Schneefallgr.¹", value: (f) => cell(f.snowLine, (v) => `${formatNumber(v)} m`) },
];

/**
 * Faktentabelle eines Tages – mit genau den gerundeten Werten, die im Text stehen dürfen.
 * Ab md eine Tabelle, darunter eine Karte je Bundesland (nichts wird abgeschnitten).
 */
export function FactsTable({ day }: { day: DayFacts }) {
  const partial = partialLabel(day);
  const n = derivedCounts(day);
  const rows = day.cities.map((c) => ({ c, f: roundFacts(c) }));
  const title = (
    <>
      <span className="font-semibold">Faktentabelle {formatDayLong(day.date)}</span>
      {partial && <span className="ml-2 text-muted">({partial})</span>}
    </>
  );

  return (
    <div className="rounded-lg border border-line bg-surface">
      {/* Tabelle ab mittlerer Breite */}
      <table className="hidden w-full border-collapse text-sm md:table">
        <caption className="px-4 pt-3 pb-2 text-left">{title}</caption>
        <thead>
          <tr className="border-y border-line bg-surface-2 text-left">
            <th scope="col" className="px-4 py-2">Bundesland</th>
            {COLUMNS.map((col, i) => (
              <th key={col.label} scope="col" className={`py-2 text-right ${i === COLUMNS.length - 1 ? "px-4" : "px-2"}`}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, f }) => (
            <tr key={c.city.id} className="border-b border-line last:border-b-0">
              <th scope="row" className="px-4 py-2 text-left font-normal">
                <span className="font-medium">{c.city.state}</span>
                <span className="block text-xs text-muted">{c.city.name}</span>
              </th>
              {COLUMNS.map((col, i) => (
                <td key={col.label} className={`py-2 text-right tabular-nums ${i === COLUMNS.length - 1 ? "px-4" : "px-2"}`}>
                  {col.value(f)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Karten auf dem Handy */}
      <div className="md:hidden">
        <h3 className="px-4 pt-3 pb-2 text-sm">{title}</h3>
        <ul className="divide-y divide-line border-t border-line">
          {rows.map(({ c, f }) => (
            <li key={c.city.id} className="px-4 py-3">
              <p className="text-sm">
                <span className="font-semibold">{c.city.state}</span>
                <span className="text-muted"> · {c.city.name}</span>
              </p>
              <dl className="mt-1 grid grid-cols-3 gap-x-3 gap-y-1 text-sm min-[420px]:grid-cols-4">
                {COLUMNS.map((col) => (
                  <div key={col.label}>
                    <dt className="text-xs text-muted">{col.short}</dt>
                    <dd className="tabular-nums">{col.value(f)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>

      <p className="border-t border-line px-4 py-2 text-xs text-muted">
        Werte je Landeshauptstadt, gerundet: Temperatur auf ganze Grad, Niederschlag auf 1 mm (darunter
        0,1 mm), Sonne auf ganze Stunden, Böen auf 5 km/h, Schneefallgrenze auf 100 m. ¹ Höhe über
        Grund, nur aus Stunden mit Niederschlag; „–“ = kein Niederschlag. ² Schneefall als
        Wasserwert (mm), nicht Schneehöhe; „Schnee“ im Text ab {SNOW_MIN_MM} mm.
      </p>
      <p className="border-t border-line px-4 py-2 text-xs">
        <span className="font-semibold">Abgeleitet (Anzahl Landeshauptstädte):</span> Niederschlag {n.wet} ·
        trocken {n.dry} · Schnee ab {SNOW_MIN_MM} mm {n.snow} · Schneefall überhaupt {n.anySnowfall} ·
        Sturm {n.storm} · Frost {n.frost} · Glättegefahr {n.icy}
      </p>
    </div>
  );
}
