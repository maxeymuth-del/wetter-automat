# Deployment auf Vercel

Diese Anleitung bringt den Wetter-Automat ins Netz, Schritt für Schritt und ohne Vorwissen. Es gibt zwei Wege:

- **Weg A: über GitHub (empfohlen).** Der Code liegt auf GitHub, Vercel baut bei jeder Änderung automatisch neu. So sehen auch Bewerbungsleser den Code.
- **Weg B: direkt mit der Vercel-Kommandozeile.** Das geht schneller, braucht aber kein GitHub. Neu gebaut wird nur, wenn du den Befehl ausführst.

Für beide Wege brauchst du ein kostenloses Konto bei [vercel.com](https://vercel.com). Der Hobby-Plan reicht.

> **Wichtig:** Der Anthropic-Key kommt **nur** in die Einstellungen von Vercel. Er gehört nie in den Code und nie in ein Commit. Die Datei `.env.local` ist in `.gitignore` und wird nicht hochgeladen.

## Vorher prüfen

Im Projektordner:

```bash
npm test
npm run build
```

Beide müssen ohne Fehler durchlaufen. Der Build funktioniert auch **ohne** Key. Die App schreibt dann Regel-Entwürfe, und „Mit Claude schreiben“ zeigt den Hinweis „Kein KI-Key hinterlegt – Regel-Entwurf angezeigt.“

## Weg A: GitHub + Vercel

### 1. Repository auf GitHub anlegen

1. Auf [github.com](https://github.com) anmelden.
2. Oben rechts auf **+** klicken, dann **New repository** wählen.
3. Als Name `wetter-automat` eingeben und **Private** oder **Public** wählen. Public ist gut für die Bewerbung, der Code enthält keinen Key.
4. **Keine** README, .gitignore oder Lizenz hinzufügen, das Projekt hat schon alles.
5. **Create repository** klicken.

### 2. Code hochladen

GitHub zeigt danach eine Adresse wie `https://github.com/DEIN-NAME/wetter-automat.git`. Im Projektordner im Terminal:

```bash
git remote add origin https://github.com/DEIN-NAME/wetter-automat.git
```

```bash
git push -u origin main
```

Bei der ersten Anmeldung fragt GitHub nach Benutzername und Passwort. Statt des Passworts brauchst du einen *Personal Access Token*: GitHub → Profilbild → **Settings** → **Developer settings** → **Personal access tokens**. Einfacher geht es mit der App [GitHub Desktop](https://desktop.github.com), die das Anmelden übernimmt.

### 3. Projekt in Vercel importieren

1. Auf [vercel.com](https://vercel.com) mit **Continue with GitHub** anmelden.
2. **Add New…** → **Project** klicken.
3. Unter **Import Git Repository** das Repository `wetter-automat` suchen und **Import** klicken. Fehlt es in der Liste: **Adjust GitHub App Permissions** und Vercel den Zugriff auf dieses Repository erlauben.
4. Vercel erkennt **Next.js** automatisch. Build-Befehl und Ausgabeordner bleiben, wie sie sind.
5. **Environment Variables** aufklappen und eintragen:

   | Key | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | dein Key (beginnt mit „sk-ant“) |
   | `ACCESS_CODE` | ein Zugangscode deiner Wahl, z. B. drei Wörter mit Bindestrich |
   | `CLAUDE_MODEL` | `claude-sonnet-5-5` (optional) |

6. **Deploy** klicken. Nach etwa einer Minute ist die App unter einer Adresse wie `wetter-automat-xyz.vercel.app` erreichbar.

Ab jetzt baut Vercel bei jedem `git push` automatisch neu.

## Weg B: Vercel-Kommandozeile

Im Projektordner:

```bash
npx vercel login
```

Anmeldung im Browser bestätigen. Dann:

```bash
npx vercel
```

Die Fragen beantworten: Projekt neu anlegen (**Y**), Name `wetter-automat`, Ordner `./`. Die Einstellungen werden erkannt, also nichts ändern. Das Ergebnis ist eine *Preview*-Adresse.

Key hinterlegen (der Befehl fragt nach dem Wert, er landet nicht im Code):

```bash
npx vercel env add ANTHROPIC_API_KEY production
```

Zugangscode hinterlegen (ohne ihn bleibt die App gesperrt):

```bash
npx vercel env add ACCESS_CODE production
```

Dann veröffentlichen:

```bash
npx vercel --prod
```

## Zugangscode

Die App ist nur mit Zugangscode nutzbar. **Ohne `ACCESS_CODE` zeigt die Live-Seite „Zugangscode nicht konfiguriert“** und bleibt gesperrt, damit niemand aus Versehen eine offene Demo mit deinem Anthropic-Key betreibt.

- **Code wählen:** lang genug und nicht zu erraten, z. B. `regen-wien-laterne`. Er steht nur in Vercel, nicht im Code.
- **Weitergeben:** Schick den Code nur an die Personen, die die Demo sehen sollen, z. B. die Redaktion oder die Bewerbungsleser. Sie geben ihn einmal ein und bleiben 30 Tage angemeldet.
- **Ändern:** Vercel → Projekt → **Settings** → **Environment Variables** → `ACCESS_CODE` bearbeiten, dann **Redeploy**. Alle müssen danach den neuen Code eingeben.
- **Quellcode verbergen (optional):** Der Code schützt nur die App. Das GitHub-Repository bleibt öffentlich lesbar. Wer auch den Quellcode verbergen will: GitHub → Repository → **Settings** → ganz unten **Danger Zone** → **Change repository visibility** → **Make private**. Das Deployment auf Vercel funktioniert trotzdem weiter.

## Key oder Code später ändern

Vercel → Projekt → **Settings** → **Environment Variables**. Nach einer Änderung unter **Deployments** beim letzten Deployment **⋯** → **Redeploy** wählen, erst dann gilt der neue Wert.

## Kosten und Grenzen

- **Vercel:** Der Hobby-Plan ist kostenlos. Die Seite selbst ist statisch und wird alle 30 Minuten mit neuen GeoSphere-Daten erneuert.
- **Laufzeit:** Die Claude-Route hat `maxDuration = 120` Sekunden. Laut Vercel-Doku (Stand August 2026) liegt das Maximum auch im Hobby-Plan bei 300 Sekunden, das passt also. Ein Entwurf dauert erfahrungsgemäß 15 bis 25 Sekunden.
- **Anthropic:** Jeder Klick auf „Mit Claude schreiben“ kostet ein paar Cent. Das Rate-Limit erlaubt 10 Entwürfe pro IP und Stunde. Der Zähler liegt im Speicher jeder Vercel-Instanz, ist also eine Demo-Lösung und keine harte Kostengrenze. Setz deshalb in der [Anthropic Console](https://console.anthropic.com) unter **Settings** → **Limits** ein monatliches Ausgabenlimit.
- **GeoSphere:** Die API erlaubt 240 Anfragen pro Stunde. Die App stellt höchstens zwei pro Stunde, weil das Ergebnis 30 Minuten gespeichert wird.

## Nach dem Deployment prüfen

1. Die Adresse öffnen. Es erscheint die Seite „Zugangscode“. Einen falschen Code testen („Code stimmt nicht.“), dann den richtigen eingeben.
2. Der gelbe Hinweis „Entwurf – vor Veröffentlichung prüfen“ und der Datenstand sind sichtbar.
3. **Regel-Entwurf** klicken. Der Zahlen-Check meldet „Alle … Zahlen stehen in der Faktentabelle“.
4. **Mit Claude schreiben** klicken. Der Text erscheint live, oben steht „Entwurf von Claude (claude-sonnet-5-5)“.
5. Die Live-Adresse im README bei **Live:** eintragen.
