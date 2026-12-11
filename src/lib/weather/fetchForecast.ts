import { z } from "zod";
import { CITIES, type City } from "./cities";

export const FORECAST_ENDPOINT =
  "https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nwp-v2-1h-1km";

/** Die sieben Parameter, die wir abrufen. */
export const PARAMETERS = ["2t", "tp", "sf", "tcc", "10fg", "sund", "snowlmt"] as const;
export type Parameter = (typeof PARAMETERS)[number];

/** Zeitreihe pro Parameter; `null` = kein Wert vom Modell. */
export type Series = Record<Parameter, (number | null)[]>;

export interface CityForecast {
  city: City;
  series: Series;
}

export interface ForecastData {
  /** Modelllauf (ISO, UTC). */
  referenceTime: string;
  /** Stündliche Zeitstempel (ISO, UTC). Jeder Wert „der letzten Stunde“ endet hier. */
  timestamps: string[];
  cities: CityForecast[];
}

export class ForecastError extends Error {
  constructor(
    message: string,
    readonly kind: "network" | "http" | "invalid",
  ) {
    super(message);
    this.name = "ForecastError";
  }
}

/** Baut die URL für EINE Anfrage mit allen Städten und Parametern. */
export function buildForecastUrl(cities: readonly City[] = CITIES): string {
  const params = new URLSearchParams();
  for (const p of PARAMETERS) params.append("parameters", p);
  for (const c of cities) params.append("lat_lon", `${c.lat},${c.lon}`);
  params.append("output_format", "geojson");
  // GEOSPHERE_ENDPOINT nur zum Testen eines Ausfalls (z. B. auf eine ungültige Adresse setzen).
  const base = process.env.GEOSPHERE_ENDPOINT?.trim() || FORECAST_ENDPOINT;
  return `${base}?${params.toString()}`;
}

const valueSchema = z.number().nullable();

const parameterSchema = z.object({
  unit: z.string().optional(),
  data: z.array(valueSchema),
});

export const forecastResponseSchema = z.object({
  reference_time: z.string(),
  timestamps: z.array(z.string()).min(1),
  features: z.array(
    z.object({
      geometry: z.unknown().optional(),
      properties: z.object({
        parameters: z.object(
          Object.fromEntries(PARAMETERS.map((p) => [p, parameterSchema])) as Record<
            Parameter,
            typeof parameterSchema
          >,
        ),
      }),
    }),
  ),
});

/** Prüft die Rohantwort und ordnet die Features den Städten zu. */
export function parseForecast(json: unknown, cities: readonly City[] = CITIES): ForecastData {
  const result = forecastResponseSchema.safeParse(json);
  if (!result.success) {
    throw new ForecastError(
      `Die Antwort von GeoSphere hat ein unerwartetes Format: ${result.error.issues[0]?.message ?? "unbekannt"}`,
      "invalid",
    );
  }
  const raw = result.data;
  if (raw.features.length !== cities.length) {
    throw new ForecastError(
      `GeoSphere lieferte ${raw.features.length} statt ${cities.length} Orte.`,
      "invalid",
    );
  }
  const n = raw.timestamps.length;
  return {
    referenceTime: raw.reference_time,
    timestamps: raw.timestamps,
    cities: raw.features.map((feature, i) => {
      const series = {} as Series;
      for (const p of PARAMETERS) {
        const data = feature.properties.parameters[p].data;
        if (data.length !== n) {
          throw new ForecastError(
            `Zeitreihe „${p}“ für ${cities[i].name} hat ${data.length} statt ${n} Werte.`,
            "invalid",
          );
        }
        series[p] = data;
      }
      return { city: cities[i], series };
    }),
  };
}

/**
 * Holt die Prognose für alle Städte in einer einzigen Anfrage.
 * Caching passiert eine Ebene höher (`server.ts`), damit diese Funktion testbar bleibt.
 */
export async function fetchForecast(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 25_000,
): Promise<ForecastData> {
  let res: Response;
  try {
    res = await fetchImpl(buildForecastUrl(), {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new ForecastError("GeoSphere Austria ist nicht erreichbar.", "network");
  }
  if (!res.ok) {
    const hint = res.status === 429 ? " (Abruflimit erreicht)" : "";
    throw new ForecastError(`GeoSphere Austria antwortet mit Fehler ${res.status}${hint}.`, "http");
  }
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new ForecastError("Die Antwort von GeoSphere ist kein gültiges JSON.", "invalid");
  }
  return parseForecast(json);
}
