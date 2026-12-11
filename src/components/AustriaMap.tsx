import { useId } from "react";
import { partialLabel, type DayFacts } from "@/lib/weather/aggregate";
import { conditions, roundFacts } from "@/lib/weather/facts";
import { formatNumber, formatPrecip } from "@/lib/weather/rounding";
import { MAP_HEIGHT, MAP_WIDTH, STATE_PATHS, project } from "@/lib/map/austria";

/**
 * Wo das Etikett einer Stadt relativ zu ihrem Punkt sitzt. Wien, St. Pölten und
 * Eisenstadt liegen eng beieinander und bekommen deshalb verschiedene Richtungen;
 * Bregenz liegt am linken Rand.
 */
type Place = "top" | "bottom" | "left" | "bottom-start";
const PLACE: Record<string, Place> = {
  wien: "top",
  "st-poelten": "left",
  eisenstadt: "bottom",
  linz: "top",
  salzburg: "bottom",
  innsbruck: "bottom",
  bregenz: "bottom-start",
  klagenfurt: "top",
  graz: "top",
};

const PLACE_CLASS: Record<Place, string> = {
  top: "-translate-x-1/2 -translate-y-full -mt-1.5",
  bottom: "-translate-x-1/2 mt-1.5",
  left: "-translate-x-full -translate-y-1/2 -ml-1.5",
  "bottom-start": "-translate-x-3 mt-1.5",
};

/** Kurzformen für schmale Bildschirme (in der Redaktion gebräuchlich). */
const SHORT: Record<string, string> = {
  wien: "Wien",
  "st-poelten": "St. P.",
  linz: "Linz",
  salzburg: "Sbg.",
  innsbruck: "Ibk.",
  bregenz: "Bregenz",
  klagenfurt: "Klgft.",
  graz: "Graz",
  eisenstadt: "Eisenst.",
};

type Icon = "storm" | "snow" | "rain" | "sun";

/** Höchstens ein Symbol je Stadt – nur, wo die Wortregeln das Wort erlauben würden. */
function iconFor(day: DayFacts, i: number): Icon | null {
  const c = day.cities[i];
  const k = conditions(c);
  const f = roundFacts(c);
  if (k.storm) return "storm";
  if (k.snow) return "snow";
  if (k.wet && (f.precip ?? 0) >= 1) return "rain";
  if (!k.wet && (f.sun ?? 0) >= 5) return "sun";
  return null;
}

const ICON_LABEL: Record<Icon, string> = {
  storm: "Sturmböen",
  snow: "Schnee",
  rain: "Regen oder Niederschlag ab 1 mm",
  sun: "trocken, mindestens 5 Sonnenstunden",
};

function Glyph({ icon, className = "size-4" }: { icon: Icon; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (icon) {
    case "storm":
      return (
        <svg {...common}>
          <path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8" />
        </svg>
      );
    case "snow":
      return (
        <svg {...common}>
          <path d="M12 2v20M4 7l16 10M20 7L4 17M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" />
        </svg>
      );
    case "rain":
      return (
        <svg {...common}>
          <path d="M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z" />
        </svg>
      );
    case "sun":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      );
  }
}

const deg = (v: number | null) => (v === null ? "–" : `${formatNumber(v)}°`);

/** Klartext für Screenreader: alle Werte, die die Karte zeigt. */
function describe(day: DayFacts): string {
  return day.cities
    .map((c, i) => {
      const f = roundFacts(c);
      const icon = iconFor(day, i);
      const parts = [`${c.city.name}: höchstens ${deg(f.tMax)}, tiefstens ${deg(f.tMin)}`];
      if (f.precip !== null && f.precip > 0) parts.push(`${formatPrecip(f.precip)} mm Niederschlag`);
      if (icon) parts.push(ICON_LABEL[icon]);
      return parts.join(", ");
    })
    .join(". ") + ".";
}

/** Österreich-Karte mit Höchst- und Tiefstwert je Landeshauptstadt. */
export function AustriaMap({ day, dayLabel }: { day: DayFacts; dayLabel: string }) {
  const id = useId();
  const partial = partialLabel(day);
  const used = new Set(day.cities.map((_, i) => iconFor(day, i)).filter((x): x is Icon => x !== null));
  // Wien liegt als Loch in Niederösterreich – deshalb zuletzt zeichnen.
  const states = Object.keys(STATE_PATHS).sort((a, b) => (a === "Wien" ? 1 : b === "Wien" ? -1 : 0));

  return (
    <figure className="rounded-lg border border-line bg-surface p-3 sm:p-4">
      <figcaption className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span id={`${id}-title`} className="font-semibold">
          Höchst- und Tiefstwerte {dayLabel}
        </span>
        {partial && <span className="text-muted">{partial}</span>}
      </figcaption>

      <div role="img" aria-labelledby={`${id}-title`} aria-describedby={`${id}-desc`} className="relative">
        <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} className="block h-auto w-full" aria-hidden="true">
          {states.map((s) => (
            <path
              key={s}
              d={STATE_PATHS[s]}
              className="fill-land stroke-land-line"
              strokeWidth={3}
              strokeLinejoin="round"
            />
          ))}
          {/* Außengrenze dezent betonen */}
          {states.map((s) => (
            <path key={`${s}-edge`} d={STATE_PATHS[s]} fill="none" className="stroke-land-edge" strokeWidth={1} opacity={0.6} />
          ))}
        </svg>

        {day.cities.map((c, i) => {
          const [x, y] = project(c.city.lon, c.city.lat);
          const f = roundFacts(c);
          const icon = iconFor(day, i);
          const place = PLACE[c.city.id] ?? "top";
          return (
            <div
              key={c.city.id}
              className="absolute"
              style={{ left: `${(x / MAP_WIDTH) * 100}%`, top: `${(y / MAP_HEIGHT) * 100}%` }}
            >
              <span className="absolute size-2 -translate-1/2 rounded-full border-2 border-surface bg-ink" />
              <span
                className={`absolute flex items-center gap-0.5 rounded border border-line-strong bg-surface px-1 py-0.5 text-[11px] leading-none sm:text-xs whitespace-nowrap shadow-sm sm:px-1.5 sm:py-1 ${PLACE_CLASS[place]}`}
              >
                <span className="font-medium text-muted sm:hidden">{SHORT[c.city.id] ?? c.city.name}</span>
                <span className="hidden font-medium text-muted sm:inline">{c.city.name}</span>
                <span className="font-bold tabular-nums">{deg(f.tMax)}</span>
                <span className="hidden text-muted tabular-nums sm:inline">{deg(f.tMin)}</span>
                {icon && <Glyph icon={icon} className="size-3.5 text-accent" />}
              </span>
            </div>
          );
        })}
      </div>

      <p id={`${id}-desc`} className="sr-only">
        {describe(day)}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden="true">
        <span>
          <b className="text-ink">fett</b> Höchstwert<span className="hidden sm:inline">, daneben Tiefstwert</span>
        </span>
        {[...used].map((icon) => (
          <span key={icon} className="inline-flex items-center gap-1">
            <Glyph icon={icon} className="size-3.5 text-accent" /> {ICON_LABEL[icon]}
          </span>
        ))}
      </div>
    </figure>
  );
}
