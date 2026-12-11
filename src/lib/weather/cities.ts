/**
 * Die neun Landeshauptstädte. Die Reihenfolge ist gleichzeitig die Reihenfolge
 * der `lat_lon`-Parameter in der Anfrage – und damit der `features` in der Antwort.
 */
export interface City {
  /** Stabiler Schlüssel, z. B. für React-Keys und die Karte. */
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
}

export const CITIES: readonly City[] = [
  { id: "wien", name: "Wien", state: "Wien", lat: 48.2082, lon: 16.3738 },
  { id: "st-poelten", name: "St. Pölten", state: "Niederösterreich", lat: 48.2047, lon: 15.6256 },
  { id: "linz", name: "Linz", state: "Oberösterreich", lat: 48.3069, lon: 14.2858 },
  { id: "salzburg", name: "Salzburg", state: "Salzburg", lat: 47.8095, lon: 13.055 },
  { id: "innsbruck", name: "Innsbruck", state: "Tirol", lat: 47.2692, lon: 11.4041 },
  { id: "bregenz", name: "Bregenz", state: "Vorarlberg", lat: 47.5031, lon: 9.7471 },
  { id: "klagenfurt", name: "Klagenfurt", state: "Kärnten", lat: 46.6365, lon: 14.3122 },
  { id: "graz", name: "Graz", state: "Steiermark", lat: 47.0707, lon: 15.4395 },
  { id: "eisenstadt", name: "Eisenstadt", state: "Burgenland", lat: 47.8456, lon: 16.5233 },
];
