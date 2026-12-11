// Erzeugt src/lib/map/austria.ts aus Natural Earth (Public Domain):
//   ne_10m_admin_1_states_provinces.geojson
// Aufruf: node scripts/build-map.mjs <pfad/zur/geojson>
// Projektion: einfache Rechteckprojektion mit Breitenkorrektur (für Österreich ausreichend),
// Vereinfachung: Douglas-Peucker in SVG-Einheiten.
import fs from "node:fs";

const [, , input] = process.argv;
if (!input) throw new Error("Pfad zur Natural-Earth-GeoJSON fehlt.");

const STATES = ["Wien", "Niederösterreich", "Oberösterreich", "Salzburg", "Tirol", "Vorarlberg", "Kärnten", "Steiermark", "Burgenland"];
const ALIASES = { Vienna: "Wien", "Lower Austria": "Niederösterreich", "Upper Austria": "Oberösterreich", Tyrol: "Tirol", Carinthia: "Kärnten", Styria: "Steiermark" };

const gj = JSON.parse(fs.readFileSync(input, "utf8"));
const feats = gj.features.filter((f) => f.properties.adm0_a3 === "AUT");
if (feats.length !== 9) throw new Error(`Erwartet 9 Bundesländer, gefunden ${feats.length}`);

const LAT0 = 47.6;
const K = Math.cos((LAT0 * Math.PI) / 180);
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
const raw = (lon, lat) => [lon * K, -lat];
for (const f of feats) {
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) for (const [lon, lat] of poly[0]) {
    const [x, y] = raw(lon, lat);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
}
const W = 1000, PAD = 16;
const scale = (W - 2 * PAD) / (maxX - minX);
const H = Math.round((maxY - minY) * scale + 2 * PAD);
const project = (lon, lat) => {
  const [x, y] = raw(lon, lat);
  return [PAD + (x - minX) * scale, PAD + (y - minY) * scale];
};

function dp(points, eps) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points[points.length - 1]];
  let idx = 0, dmax = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1e-9;
    const d = Math.abs(dy * px - dx * py + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > dmax) { dmax = d; idx = i; }
  }
  if (dmax <= eps) return [a, b];
  return [...dp(points.slice(0, idx + 1), eps).slice(0, -1), ...dp(points.slice(idx), eps)];
}

// Geschlossener Ring: am entferntesten Punkt teilen, beide Hälften vereinfachen.
function simplifyRing(ring, eps) {
  const a = ring[0];
  let far = 1, best = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    const d = Math.hypot(ring[i][0] - a[0], ring[i][1] - a[1]);
    if (d > best) { best = d; far = i; }
  }
  const left = dp(ring.slice(0, far + 1), eps);
  const right = dp(ring.slice(far), eps);
  return [...left.slice(0, -1), ...right];
}

const EPS = 0.6;
const out = {};
for (const f of feats) {
  const n = f.properties.name;
  const name = STATES.includes(n) ? n : ALIASES[n] ?? ALIASES[f.properties.name_en];
  if (!STATES.includes(name)) throw new Error(`Unbekanntes Bundesland: ${n}`);
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  let d = "";
  for (const poly of polys) {
    const pts = simplifyRing(poly[0].map(([lon, lat]) => project(lon, lat)), EPS);
    if (pts.length < 4) continue;
    d += "M" + pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L") + "Z";
  }
  out[name] = d;
}

const ts = `// Automatisch erzeugt von scripts/build-map.mjs – nicht von Hand ändern.
// Quelle: Natural Earth, ne_10m_admin_1_states_provinces (Public Domain),
// https://www.naturalearthdata.com – „Made with Natural Earth.“
// Vereinfacht (Douglas-Peucker, ${EPS} Einheiten) und projiziert.

export const MAP_WIDTH = ${W};
export const MAP_HEIGHT = ${H};

/** SVG-Pfade der Bundesländergrenzen */
export const STATE_PATHS: Record<string, string> = ${JSON.stringify(out, null, 2)};

const MIN_X = ${minX};
const MIN_Y = ${minY};
const SCALE = ${scale};
const K = ${K};
const PAD = ${PAD};

/** Rechnet Länge/Breite in Kartenkoordinaten um (gleiche Projektion wie die Grenzen). */
export function project(lon: number, lat: number): [number, number] {
  return [PAD + (lon * K - MIN_X) * SCALE, PAD + (-lat - MIN_Y) * SCALE];
}
`;
fs.writeFileSync(new URL("../src/lib/map/austria.ts", import.meta.url), ts);
console.log("ok", W, H, Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])));
