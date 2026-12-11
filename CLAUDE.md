@AGENTS.md

# Wetter-Automat – Projektregeln

## Zweck

Web-App, die aus der Prognose von GeoSphere Austria automatisch eine Wettermeldung für alle neun Bundesländer schreibt. Bewerbungsprojekt für die KI-Stelle bei einer österreichischen Gratis-Tageszeitung. Die App nimmt Routine ab, **der Mensch entscheidet**: Ein Redakteur prüft, bearbeitet und kopiert den Entwurf. Nichts wird automatisch veröffentlicht.

## Datenquelle

- Endpoint: `https://dataset.api.hub.geosphere.at/v1/timeseries/forecast/nwp-v2-1h-1km`
- Metadaten: Endpoint + `/metadata` (enthält `last_forecast_reftime` und alle Parameter).
- Kein API-Key. CORS offen (`access-control-allow-origin: *`).
- Limits: 5 Anfragen/s, 240/h. **Alle neun Städte in EINER Anfrage** (mehrere `lat_lon`), Ergebnis 30 Minuten cachen.
- `output_format=geojson`. Die Reihenfolge der `features` entspricht der Reihenfolge der `lat_lon`-Parameter.
- Parameter (alle „der letzten Stunde“ gelten für die Stunde, die mit dem Zeitstempel **endet**):
  - `2t` Temperatur in °C
  - `tp` Niederschlag der letzten Stunde in mm (kg/m²) → Tagessumme
  - `sf` Schneefall der letzten Stunde in mm Wasseräquivalent (kg/m²) → Tagessumme
  - `tcc` Bewölkung in %
  - `10fg` stärkste Böe der letzten Stunde in m/s → × 3,6 = km/h
  - `sund` Sonnenscheindauer der letzten Stunde in s → Summe / 3600 = Stunden
  - `snowlmt` Schneefallgrenze in m **über Grund** (laut Metadaten: „height above ground where falling snow melts“)
- **Schneefallgrenze (Entscheidung Max, 11.12.2026):** Nur Stunden mit Niederschlag (`tp` > 0) werten. Ohne Niederschlag am Tag gibt es keine Schneefallgrenze (Tabelle zeigt „–“). In der Tabelle als Höhe über Grund kennzeichnen. Im Text nur nennen, wenn an dem Tag auch Schneefall gemeldet ist, und vorsichtig formulieren („zeitweise“, „rund“).
- Zeitstempel sind UTC. Tage werden in **Europe/Vienna** gebildet (Sommer-/Winterzeit über `Intl`, nie feste Offsets). Ein Stundenwert mit Zeitstempel 00:00 lokal gehört zum Vortag.
- Modelllauf alle 3 Stunden, Prognose bis +60 h ab Modelllauf; die API liefert ab der aktuellen Stunde, also rund 57 Stunden. Teil-Tage kennzeichnen („Werte ab 9 Uhr“, „Werte bis 16 Uhr“).
- **Lizenz (geprüft am 11.12.2026 auf data.hub.geosphere.at):** Datensatz „Hochauflösendes Wettermodell für Österreich (C-LAEF AlpeAdria deterministisch)“, DOI https://doi.org/10.60669/rv80-9d61, Lizenz **Creative Commons Namensnennung 4.0 International (CC BY 4.0)**. Die Nutzungsbedingungen (https://data.hub.geosphere.at/legal) verlangen wörtlich die Nennung: **„Datenquelle: GeoSphere Austria - https://data.hub.geosphere.at“**. In der App immer sichtbar anzeigen, mit Link auf die Lizenz und dem Hinweis, dass die Werte aggregiert/verarbeitet wurden.

## Städte (Reihenfolge = Reihenfolge der Anfrage)

| Stadt | Bundesland | lat, lon |
|---|---|---|
| Wien | Wien | 48.2082, 16.3738 |
| St. Pölten | Niederösterreich | 48.2047, 15.6256 |
| Linz | Oberösterreich | 48.3069, 14.2858 |
| Salzburg | Salzburg | 47.8095, 13.0550 |
| Innsbruck | Tirol | 47.2692, 11.4041 |
| Bregenz | Vorarlberg | 47.5031, 9.7471 |
| Klagenfurt | Kärnten | 46.6365, 14.3122 |
| Graz | Steiermark | 47.0707, 15.4395 |
| Eisenstadt | Burgenland | 47.8456, 16.5233 |

## Technik

- Next.js (App Router, Version 16, Cache Components aktiv) mit TypeScript und Tailwind CSS. Deployment auf Vercel.
- Vor Code-Änderungen an Next.js-APIs die Doku in `node_modules/next/dist/docs/` lesen (siehe AGENTS.md).
- Cache des GeoSphere-Abrufs über `'use cache'` + `cacheLife` (revalidate 1800 s).
- `ANTHROPIC_API_KEY` **nur serverseitig** in einer API-Route. Nie im Browser-Code, nie mit `NEXT_PUBLIC_`. `.env.local` ist in `.gitignore`, Vorlage ist `.env.example`.
- Claude über `@anthropic-ai/sdk`. Modell aus `CLAUDE_MODEL`, Standard `claude-sonnet-5-5`.
- Antwort als Tool Use / JSON anfordern und mit `zod` prüfen. Ungültig → 1 Retry, dann Regel-Entwurf mit sichtbarem Hinweis.
- Rate-Limit der Claude-Route: 10 Anfragen pro IP und Stunde, im Speicher (Demo-Lösung, im README erwähnen).
- **Claude-Anbindung (Phase 3):** `POST /api/draft` mit `{ date }` holt die Fakten selbst und streamt NDJSON (`start`, `delta`, `retry`, `done`). Code: `src/lib/claude/` (Prompt, Schema, Aufruf), `src/lib/server/` (Ablauf, Rate-Limit). Strukturierte Ausgabe über `output_config.format` (JSON-Schema), Prüfung mit zod; `effort: "medium"`, `max_tokens: 16000`, Streaming mit `finalMessage()`. Kein `temperature`/`top_p`, kein Assistant-Prefill, kein `thinking: disabled`, kein erzwungenes `tool_choice` (alles 400 bei Sonnet 5.5). Refusal-Fallback serverseitig mit Beta `server-side-fallback-2026-07-01` und `fallbacks: "default"` – nur für Modelle, die ihn kennen. `stop_reason` immer vor dem Inhalt prüfen. Tests mocken das SDK, es gibt keine echten API-Aufrufe in Tests.

## Textregeln (gehen in den System-Prompt)

- Kurze Sätze. Schlagzeile mit Zahl. Österreichisches Deutsch (Jänner, heuer). Leser per du. Dezimalkomma.
- Nur Zahlen und Orte aus den gelieferten Fakten. Nichts erfinden: keine Warnstufen, keine Zitate, keine Ereignisse, keine Rekordvergleiche.
- „Sturm“ erst ab Böen von 75 km/h (ungerundeter Wert). „Glätte“ nur, wenn der Tiefstwert unter 0 °C liegt und Niederschlag gemeldet ist.
- **Schnee-Schwelle** (`SNOW_MIN_MM = 1` in `src/lib/weather/facts.ts`): Ab 1 mm Schneefall (Wasserwert, Tagessumme) heißt es „Schnee“, das darf auch in Schlagzeile und Push. Darunter, aber > 0: nur „vereinzelt Schneeflocken“, ohne Mengenangabe, nie in Schlagzeile oder Push. Ohne Schneefall in den Daten kein Schnee-Wort. Schneemengen sind Wasserwert, keine Schneehöhe.
- Schlagzeile immer mit Zahl, aber ohne schiefe Kombinationen (nicht „Schnee in Innsbruck: höchstens 6 Grad“). Gut: „Morgen Schnee in drei Landeshauptstädten – Höchstwerte 3 bis 7 Grad“.
- Anzahlen von Landeshauptstädten („drei“, „neun“) gelten als abgeleitete Fakten und werden **immer als Wort** geschrieben („zwei Landeshauptstädte“, nie „2 Landeshauptstädte“).
- Keine Nullwerte als Zahl („0 Sonnenstunden“, „0 mm“): in Worten („kaum Sonne“, „trocken“) oder weglassen.
- Keine Bewertungen, die nicht aus den Zahlen folgen (Ergebnis des ersten echten Claude-Laufs am 11.12.2026: „bleibt mild“ bei 1 bis 7 Grad). Schwellen in `src/lib/weather/facts.ts`: „mild“ ab `MILD_MIN_C = 10` °C Höchstwert, „frühlingshaft“ ab `SPRING_MIN_C = 15` °C (ungerundet; im Bundesland-Absatz zählt die eigene Stadt). „Eisig“ und Ähnliches nur bei deutlichen Minusgraden. Der Wortregel-Check warnt bei „mild“/„frühlingshaft“ unter der Schwelle.
- Nur schreiben, was passiert, nicht was ausbleibt („Kein Sturm in Sicht“ löst sonst den Wortregel-Check aus). Keine Tageszeiten zu Tiefst- und Höchstwerten, die Fakten enthalten keine Uhrzeit. Der Wortregel-Check warnt bei Tageszeiten („in der Früh“, „am Morgen“, „in der Nacht“). Der Prompt endet mit einer Selbstprüfung auf diese häufigen Fehler (Ergebnis des dritten echten Laufs: „ohne Sturm“ und „in der Früh“ kamen trotz Regel vor – der Check bleibt das Sicherheitsnetz).
- Hashtags im Social-Post sind vorerst erlaubt.
- Ausgaben: Schlagzeile, Lead, ein Absatz pro Bundesland, Push-Nachricht (max. 110 Zeichen), Social-Post (max. 200 Zeichen).

## Zahlen-Check

Jede Zahl im Text muss (gerundet) in der Faktentabelle vorkommen, sonst wird sie im Entwurf rot markiert. Erlaubt sind außerdem: Stunden eines Teil-Tages, Tag und Jahr des Datums und abgeleitete Anzahlen (in wie vielen Landeshauptstädten Schnee, Regen, Sturm, Frost, Glätte …), auch als Zahlwort (zwei bis zwölf).

Rundungsregeln (`src/lib/weather/rounding.ts`):
- Temperatur: ganze Grad
- Niederschlag und Schnee: auf 1 mm; unter 1 mm mit einer Kommastelle
- Sonne: ganze Stunden
- Böen: auf 5 km/h
- Schneefallgrenze: auf 100 m
- Formatierung de-AT mit Dezimalkomma

## Oberfläche

- Eine Seite im Stil eines Wetter-Desks: Österreich-Karte (SVG, Bundesländergrenzen aus frei lizenzierter Quelle, Quelle angeben) mit Temperatur je Landeshauptstadt, daneben der Entwurf, darunter die Faktentabelle.
- Tagesauswahl heute / morgen / übermorgen. Formatauswahl Online-Artikel / Push / Social.
- Knöpfe „Mit Claude schreiben“, „Regel-Entwurf“, „Kopieren“. Ladezustand mit gestreamtem Text. Verständliche Fehler (API nicht erreichbar, Limit erreicht).
- Immer sichtbar: „Entwurf – vor Veröffentlichung prüfen“, Datenstand (Modelllauf in Wiener Zeit), Quelle.
- **Kein** Logo, keine Schrift, keine Farben der Zeitung nachbauen. Eigenes, neutrales Design.
- Mobil gut, barrierefrei (Kontrast, Tastatur, Alt-Texte), Hell- und Dunkelmodus.
- **Zugangscode (Wunsch Max, 11.12.2026):** Live-Demo nur mit Code. `ACCESS_CODE` (Env), `src/proxy.ts` schützt alle Seiten und APIs außer `/zugang` und `/api/zugang`. Cookie `wa_zugang` = HMAC-SHA256 (Web Crypto) aus dem Code, httpOnly, Secure, SameSite=Lax, 30 Tage. Zeitkonstanter Vergleich, 10 Versuche pro IP und 15 Min. Ohne Code: Entwicklung offen, Produktion gesperrt (503, fail closed). Repo bleibt öffentlich, App ist geschützt.
- **Umsetzung (Phase 4):**
  - Farben nur über CSS-Variablen in `src/app/globals.css` (Papierton, Petrol-Akzent `#0f5c73`, kein Rot als Markenfarbe; Rot nur für Fehler). Tailwind-Klassen wie `bg-surface`, `text-muted`, `border-line`. Alle Text-Paare ≥ 4,5:1 (geprüft).
  - Theme als `data-theme` auf `<html>`, gesetzt vom Inline-Skript `THEME_SCRIPT` (`src/lib/ui/theme.ts`) vor dem ersten Paint; Wahl in `localStorage` (`wetter-automat-theme`), sonst Systemeinstellung. Umschalter: `src/components/ThemeToggle.tsx`.
  - Schriften: Systemschriften (keine Webfonts), Überschrift in System-Serif.
  - Karte: `src/components/AustriaMap.tsx`, Grenzen aus `src/lib/map/austria.ts` (erzeugt mit `node scripts/build-map.mjs <ne_10m_admin_1_states_provinces.geojson>`). Quelle Natural Earth, Public Domain, Hinweis „Made with Natural Earth“ im Footer. Wien zuletzt zeichnen (liegt als Loch in Niederösterreich). Symbole nur, wo die Wortregeln das Wort erlauben (Sturm, Schnee ab 1 mm, Niederschlag ab 1 mm, trocken mit ≥ 5 h Sonne). Screenreader bekommen alle Werte als Beschreibung.
  - Layout: Desktop Karte + Zahlen-Check links, Entwurf rechts, Faktentabelle darunter; Handy: Entwurf, Zahlen-Check, Karte, Faktentabelle als Karten. Bedienelemente ≥ 44 px. Skip-Link „Zum Entwurf springen“.
  - Screenshots in `docs/`.

## Qualität

- Vitest (`npm test`): Tagesaggregation (inkl. Zeitumstellung und Teil-Tage), Umrechnungen, Regel-Generator, Zahlen-Abgleich. Echte API-Antwort liegt als Fixture in `src/lib/weather/__fixtures__/` – Tests laufen offline.
- `npm run lint`, `npx tsc --noEmit` und `npm run build` ohne Fehler.
- GeoSphere nicht erreichbar → letzte gespeicherte Daten mit deutlichem Hinweis, sonst klare Fehlermeldung. Umsetzung: `loadForecast()` in `src/lib/weather/server.ts` (letzter erfolgreicher Abruf je Instanz, `stale: true`); Hinweis im gelben Balken, auch wenn der Modelllauf ≥ 6 h alt ist. Ausfall testen mit `GEOSPHERE_ENDPOINT=https://example.invalid/x`. Fehlerzustand nie statisch cachen: im Fehlerfall `await connection()` in `src/app/page.tsx`, sonst bleibt nach einem langsamen Build bis zu 30 Minuten „Keine Daten“ stehen (passiert am 11.12.2026). Link-Vorschau: `src/app/opengraph-image.tsx`, Icon `src/app/icon.svg`; beide sind im Proxy-Matcher ausgenommen. Barrierefreiheit: `npm run check:ui` (axe über playwright-core mit installiertem Chrome).
- README auf Deutsch: Zweck, Screenshot, Live-Link, Installation, Umgebungsvariablen, Datenquelle/Lizenz, Ausbauideen (Bezirke, automatischer Morgenlauf, Unwetter-Trigger, Social-Grafik).

## Arbeitsweise

Fünf Phasen:
1. Gerüst, CLAUDE.md, Datenabruf und Aggregation mit Tests
2. Regel-Generator, Faktentabelle, erste Oberfläche
3. Claude-Route mit Prompt, Schema, Zahlen-Abgleich und Fallback
4. Design, Karte, Mobil, Hell/Dunkel
5. README, Vercel-Anleitung, Endcheck

Nach jeder Phase: Tests, Browser-Check, Git-Commit mit klarer Nachricht, kurzer Bericht an Max. **Vor Push oder Deployment Max fragen.** Bei Unklarheit fragen statt raten.
