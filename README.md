# Wetter-Automat

Die App schreibt aus der offiziellen Prognose von GeoSphere Austria eine fertige Wettermeldung für alle neun Bundesländer. Sie liefert einen Online-Artikel, eine Push-Nachricht und einen Social-Post. Die Redaktion prüft den Entwurf, bearbeitet ihn und kopiert ihn ins eigene System.

*Bewerbungsprojekt von Maxi Eymuth für die KI-Stelle bei der Tageszeitung „Heute“. Kein offizielles Produkt der Zeitung, eigenes neutrales Design.*

**Live:** <https://wetter-automat.vercel.app>. Der Zugangscode kommt auf Anfrage, siehe [Zugangsschutz](#zugangsschutz).

![Wetter-Automat am Desktop, heller Modus](docs/desktop-hell.png)

<p>
  <img src="docs/handy-hell.png" alt="Wetter-Automat am Handy, heller Modus" width="260">
  <img src="docs/handy-dunkel.png" alt="Wetter-Automat am Handy, dunkler Modus" width="260">
</p>

## Warum

Die tägliche Wettermeldung ist Routine. Zahlen aus einer Tabelle müssen in neun gleich gebaute Absätze. Der Wetter-Automat nimmt diese Routine ab, **die Entscheidung bleibt beim Menschen**:

- **Nichts wird automatisch veröffentlicht.** Die App erzeugt nur Entwürfe. Über der Seite steht immer „Entwurf – vor Veröffentlichung prüfen“.
- **Jede Zahl ist überprüfbar.** Neben dem Entwurf stehen die Faktentabelle und der Zahlen-Check.
- **Die KI ist optional.** Ohne Anthropic-Key schreibt ein regelbasierter Generator den Entwurf, ohne KI.

## So funktioniert es

```
GeoSphere-Prognose  →  Tagesfakten  →  Entwurf  →  Prüfung  →  Redaktion
(stündlich, 9 Städte)  (gerundet)    (Regeln oder  (Zahlen-Check,  (bearbeitet,
                                        Claude)       Wortregeln)     kopiert)
```

1. **Daten:** Eine einzige Anfrage an GeoSphere Austria liefert die stündliche Prognose für die neun Landeshauptstädte: Temperatur, Niederschlag, Schneefall, Bewölkung, Böen, Sonnenscheindauer und Schneefallgrenze. Das Ergebnis wird 30 Minuten zwischengespeichert.
2. **Fakten:**
   - Die Stundenwerte werden zu Tagesfakten je Stadt verdichtet: Tiefst- und Höchstwert, Niederschlagssumme, Sonnenstunden, stärkste Böe.
   - Die Tage werden nach Wiener Zeit gebildet, Sommer- und Winterzeit inklusive.
   - Danach wird gerundet: Temperatur auf ganze Grad, Niederschlag auf 1 mm (darunter auf 0,1 mm), Sonne auf ganze Stunden, Böen auf 5 km/h, Schneefallgrenze auf 100 m.
   - Teil-Tage werden gekennzeichnet, z. B. „Werte bis 16 Uhr“.
3. **Entwurf:**
   - **Regel-Entwurf:** Ein Generator ohne KI baut aus den Fakten Schlagzeile, Lead, neun Absätze, Push und Social.
   - **Mit Claude schreiben:** Claude bekommt *nur* die gerundeten Fakten und die Textregeln. Die Antwort kommt als JSON und wird gegen ein Schema geprüft. Ist sie ungültig, gibt es genau einen zweiten Versuch, danach den Regel-Entwurf mit sichtbarem Hinweis. Der Text erscheint live, während Claude schreibt.
4. **Prüfung:**
   - **Zahlen-Check:** Jede Zahl im Text muss in der Faktentabelle stehen, sonst wird sie rot markiert, unterstrichen und mit ✗ versehen. Erlaubt sind außerdem das Datum, die Stunden eines Teil-Tages und abgeleitete Anzahlen wie „zwei Landeshauptstädte“.
   - **Wortregeln:** Der Check warnt, wenn ein Wort nicht zu den Fakten passt. Die Regeln gelten im Absatz eines Bundeslands für dessen Landeshauptstadt:
     - „Sturm“ erst ab Böen von 75 km/h.
     - „Glätte“ nur bei Minusgraden *und* Niederschlag.
     - „Schnee“ erst ab 1 mm Wasserwert, darunter nur „vereinzelt Schneeflocken“.
     - „mild“ erst ab 10 °C, „frühlingshaft“ erst ab 15 °C.
     - Keine Tageszeiten, weil die Daten keine Uhrzeit für Tiefst- und Höchstwerte enthalten.
5. **Redaktion:** Den Text im Feld bearbeiten, der Zahlen-Check läuft dabei live mit. Dann „Kopieren“.

Dazu kommt eine Österreich-Karte mit Höchst- und Tiefstwert je Landeshauptstadt. Symbole für Sturm, Schnee, Niederschlag und Sonne erscheinen nur dort, wo auch die Wortregeln das Wort erlauben.

Die Seite funktioniert auf Desktop und Handy, im hellen und dunklen Modus. Sie ist per Tastatur bedienbar, und der Kontrast erfüllt WCAG AA (geprüft mit axe).

## Installation

Voraussetzung: [Node.js](https://nodejs.org) 24.

```bash
npm install
npm run dev
```

Dann <http://localhost:3000> öffnen. Ohne weitere Einstellungen funktioniert alles außer „Mit Claude schreiben“, das liefert dann den Regel-Entwurf.

## Umgebungsvariablen

Vorlage: `.env.example`. Für die lokale Entwicklung als `.env.local` kopieren. Diese Datei ist in `.gitignore` und wird nie committet.

| Variable | Pflicht | Bedeutung |
|---|---|---|
| `ANTHROPIC_API_KEY` | nein | Key für „Mit Claude schreiben“. Wird nur auf dem Server verwendet und nie an den Browser geschickt. Ohne Key: Regel-Entwurf. |
| `CLAUDE_MODEL` | nein | Claude-Modell, Standard `claude-sonnet-5-5`. |
| `GEOSPHERE_ENDPOINT` | nein | Nur zum Testen eines Ausfalls: andere Adresse für die Prognose. Im Betrieb leer lassen. |
| `ACCESS_CODE` | in Produktion ja | Zugangscode für die App. Wer ihn kennt, bekommt ein Cookie für 30 Tage. Lokal leer = offen; in Produktion ohne Code bleibt die App gesperrt („Zugangscode nicht konfiguriert“). |

## Tests und Prüfungen

```bash
npm test              # 114 Unit-Tests (offline, mit echter GeoSphere-Antwort als Fixture)
npm run lint          # ESLint
npm run typecheck     # TypeScript
npm run build         # Produktions-Build
```

Barrierefreiheit (axe) und Screenshots gegen einen laufenden Server:

```bash
ACCESS_CODE=test1234 npm start       # Terminal 1 (nach npm run build; ohne Code ist die App in Produktion gesperrt)
ACCESS_CODE=test1234 npm run check:ui   # Terminal 2: axe hell/dunkel, Desktop/Handy, auch die Code-Seite
ACCESS_CODE=test1234 npm run check:ui -- --shots   # zusätzlich Screenshots nach docs/
```

`check:ui` nutzt das installierte Google Chrome. Ein anderer Browser lässt sich mit `CHROME_PATH=…` angeben, eine andere Adresse mit `BASE_URL=…`.

## Deployment

Schritt-für-Schritt-Anleitung für Vercel: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Datenquelle und Lizenz

- **Wetterdaten:** Datenquelle: GeoSphere Austria - https://data.hub.geosphere.at
  - Datensatz „Hochauflösendes Wettermodell für Österreich (C-LAEF AlpeAdria deterministisch)“, DOI [10.60669/rv80-9d61](https://doi.org/10.60669/rv80-9d61).
  - Lizenz [Creative Commons Namensnennung 4.0 International (CC BY 4.0)](https://creativecommons.org/licenses/by/4.0/deed.de).
  - Die Werte werden von dieser App verdichtet und gerundet. Die Quellzeile steht in der App immer sichtbar.
- **Karte:** Made with [Natural Earth](https://www.naturalearthdata.com), Datensatz „Admin 1 – States, Provinces“ (1:10 Mio.), Public Domain.
  - Für die App vereinfacht und projiziert mit `scripts/build-map.mjs`.
- **Design:** eigenes, neutrales Design mit Systemschriften. Keine Logos, Schriften oder Farben einer Zeitung.

## Zugangsschutz

Die Live-Demo ist nur mit Zugangscode nutzbar, alle Seiten und API-Routen inklusive „Mit Claude schreiben“. So kann niemand Fremder auf deine Kosten Entwürfe erzeugen.

- **Ablauf:** Wer die Seite ohne Zugang öffnet, landet auf `/zugang` und gibt den Code ein. Bei richtigem Code setzt die App ein httpOnly-Cookie für 30 Tage. Das Cookie enthält einen HMAC-Token, nicht den Code selbst.
- **Schutz gegen Durchprobieren:** höchstens 10 Versuche pro IP in 15 Minuten.
- **Code ändern:** In Vercel `ACCESS_CODE` neu setzen und neu deployen. Danach müssen alle den neuen Code eingeben.
- **Technik:** `src/proxy.ts` (Next.js Proxy) und `src/lib/server/access.ts`. Abmelden geht mit `DELETE /api/zugang`.
- Der Code schützt die **App**. Der Quellcode auf GitHub bleibt öffentlich, solange das Repository öffentlich ist.

## Bekannte Grenzen

- **Rate-Limit nur pro Server-Instanz:** „Mit Claude schreiben“ ist auf 10 Entwürfe pro IP und Stunde begrenzt. Der Zähler liegt im Speicher, auf Vercel also pro Instanz, und beginnt nach jedem Neustart von vorn. Das reicht als Demo. Für den Betrieb wäre ein gemeinsamer Speicher nötig, z. B. Redis.
- **Schneefallgrenze über Grund:** GeoSphere liefert die Schneefallgrenze als Höhe über dem Boden, nicht über dem Meer. Gewertet werden nur Stunden mit Niederschlag. Im Text kommt sie nur vor, wenn es auch schneit.
- **Schnee als Wasserwert:** Schneemengen sind Millimeter Wasser, keine Schneehöhe.
- **Prognose ab der aktuellen Stunde:** Die API liefert rund 57 Stunden ab jetzt. „Heute“ und „übermorgen“ sind deshalb meist Teil-Tage. Das ist in der App gekennzeichnet.
- **Ausfall von GeoSphere:** Die App zeigt die zuletzt geladenen Daten mit Hinweis. Gibt es keine, kommt eine klare Fehlermeldung. Sind die Daten älter als 6 Stunden, erscheint ein Warnhinweis.
- **Claude hält sich nicht immer an jede Stilregel:** Im Test kam etwa „ohne Sturm“ vor, obwohl der Prompt das untersagt. Der Wortregel-Check fängt solche Fälle ab und zeigt sie an. Deshalb bleibt der Mensch die letzte Instanz.

## Ausbauideen

- **Bezirke:** Prognose für alle Bezirkshauptstädte, z. B. für Regionalausgaben.
- **Automatischer Morgenlauf:** Täglich um 5 Uhr einen Entwurf vorbereiten und der Redaktion schicken, aber nicht veröffentlichen.
- **Unwetter-Trigger:** Bei Sturmböen oder viel Neuschnee die Redaktion aktiv benachrichtigen.
- **Social-Grafik:** Die Karte als fertiges Bild für Social Media exportieren.

## Wie ich mit KI gearbeitet habe

Die App ist mit Claude Code als Entwicklungswerkzeug entstanden. Ich habe die Anforderungen vorgegeben und die Ergebnisse geprüft. Den Code hat Claude in fünf Phasen geschrieben: Datenabruf, Regel-Entwurf, Claude-Anbindung, Design und Endcheck. Jede Phase endete mit Tests, einem Browser-Check und einem Commit. Die Regeln für Daten, Texte und Design stehen in [CLAUDE.md](CLAUDE.md) und galten für jeden Schritt. Gegen Halluzinationen hilft kein Vertrauen, sondern Prüfung: Claude bekommt nur die gerundeten Fakten. Der Zahlen-Check und der Wortregel-Check markieren alles, was nicht belegt ist. Fehler aus echten Testläufen, etwa „mild“ bei höchstens 7 Grad oder „in der Früh“ ohne Uhrzeit in den Daten, sind als neue Regeln in Prompt und Prüfung eingeflossen.

## Technik

Next.js 16 (App Router, Cache Components), TypeScript, Tailwind CSS 4, Vitest, zod, `@anthropic-ai/sdk`. Projektregeln und Entscheidungen stehen in [CLAUDE.md](CLAUDE.md).
