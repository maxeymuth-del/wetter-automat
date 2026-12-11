import { describe, expect, it } from "vitest";
import { parsePartialDraft, previewText } from "../partialPreview";
import { wordRuleWarnings } from "../wordRules";
import { CITIES } from "../../weather/cities";
import type { DayFacts } from "../../weather/aggregate";

describe("Live-Vorschau aus unvollständigem JSON", () => {
  it("liest fertige und angefangene Felder", () => {
    const p = parsePartialDraft('{"headline":"Bis 8 Grad","lead":"Morgen wird es \\"mild\\".\\nNoch');
    expect(p.headline).toBe("Bis 8 Grad");
    expect(p.lead).toBe('Morgen wird es "mild".\nNoch');
    expect(p.paragraphs).toEqual([]);
  });
  it("liest Absätze und baut den Vorschautext", () => {
    const src = '{"headline":"H 1","lead":"L","paragraphs":[{"bundesland":"Wien","text":"Sonnig, 5 Gr';
    const p = parsePartialDraft(src);
    expect(p.paragraphs).toEqual([{ bundesland: "Wien", text: "Sonnig, 5 Gr" }]);
    expect(previewText(p)).toBe("H 1\n\nL\n\nWien\nSonnig, 5 Gr");
  });
  it("verträgt abgeschnittene Escapes", () => {
    expect(parsePartialDraft('{"headline":"A\\').headline).toBe("A");
    expect(parsePartialDraft('{"headline":"A\\u00').headline).toBe("A");
    expect(parsePartialDraft('{"headline":"\\u00e4').headline).toBe("ä");
  });
});

function day(over: Partial<DayFacts["cities"][number]> = {}): DayFacts {
  return {
    date: "2026-12-12", hours: 24, hoursInDay: 24, partial: false, fromHour: 0, untilHour: 24,
    cities: CITIES.map((city) => ({
      city, tMin: 2, tMax: 6, precipMm: 0, snowMm: 0, sunHours: 3, gustMaxKmh: 30,
      snowLineMinM: null, cloudMeanPct: 50, ...over,
    })),
  };
}

describe("Wortregeln", () => {
  it("meldet Sturm, Glätte und Schnee ohne Grundlage", () => {
    const w = wordRuleWarnings("Sturm! Glätte! Schnee!", day());
    expect(w).toHaveLength(3);
  });
  it("lässt passende Wörter durch", () => {
    expect(wordRuleWarnings("Sturmböen bis 80 km/h", day({ gustMaxKmh: 80 }))).toEqual([]);
    expect(wordRuleWarnings("Schnee in Linz", day({ precipMm: 3, snowMm: 1.2 }))).toEqual([]);
  });
  it("unter 1 mm nur Schneeflocken", () => {
    const d = day({ precipMm: 1, snowMm: 0.4 });
    expect(wordRuleWarnings("Vereinzelt Schneeflocken", d)).toEqual([]);
    expect(wordRuleWarnings("Schneefall in Linz", d)[0]).toContain("vereinzelt Schneeflocken");
  });
});

describe("Wortregeln pro Bundesland", () => {
  const d = day();
  d.cities[4] = { ...d.cities[4], tMin: -2, precipMm: 2, snowMm: 1.5, gustMaxKmh: 80 }; // nur Innsbruck

  it("prüft den Absatz eines Bundeslands gegen dessen Fakten", () => {
    const text = "Schlagzeile mit 6 Grad\n\nLead: In Innsbruck Sturm, Schnee und Glätte.\n\nWien\nVorsicht, es wird glatt. Sturm!\n\nTirol\nSchnee, Sturm, Glätte möglich.";
    const w = wordRuleWarnings(text, d);
    expect(w).toEqual([
      "Absatz Wien: „Sturm“ passt nicht zu den Fakten (keine Böen ab 75 km/h).",
      "Absatz Wien: „Glätte“ passt nicht zu den Fakten (keine Minusgrade mit Niederschlag).",
    ]);
  });
  it("Schlagzeile/Lead/Push: eine passende Stadt genügt", () => {
    expect(wordRuleWarnings("Sturm und Schnee in Tirol", d)).toEqual([]);
  });
});

describe("Regel-Entwurf hält die Wortregeln ein", () => {
  it("für alle Tage der echten GeoSphere-Antwort ohne Warnung", async () => {
    const forecastJson = (await import("../../weather/__fixtures__/forecast.json")).default;
    const { aggregateForecast } = await import("../../weather/aggregate");
    const { parseForecast } = await import("../../weather/fetchForecast");
    const { generateRuleDraft, draftToText, dayWords } = await import("../ruleDraft");
    aggregateForecast(parseForecast(forecastJson)).days.forEach((dd, i) => {
      const draft = generateRuleDraft(dd, dayWords(dd.date, i));
      for (const f of ["article", "push", "social"] as const) {
        expect(wordRuleWarnings(draftToText(draft, f), dd)).toEqual([]);
      }
    });
  });
});

describe("Wortregeln für Temperatur-Bewertungen", () => {
  it("„mild“ erst ab 10 Grad Höchstwert", () => {
    expect(wordRuleWarnings("Morgen bleibt es mild.", day({ tMax: 7 }))).toEqual([
      "Gesamttext: „mild“ passt nicht zu den Fakten (Höchstwert unter 10 Grad).",
    ]);
    expect(wordRuleWarnings("Morgen bleibt es mild.", day({ tMax: 10 }))).toEqual([]);
    expect(wordRuleWarnings("Ein milder Tag.", day({ tMax: 9.6 }))).toHaveLength(1);
  });
  it("„frühlingshaft“ erst ab 15 Grad", () => {
    expect(wordRuleWarnings("Frühlingshafte 12 Grad", day({ tMax: 12 }))).toEqual([
      "Gesamttext: „frühlingshaft“ passt nicht zu den Fakten (Höchstwert unter 15 Grad).",
    ]);
    expect(wordRuleWarnings("Frühlingshaft!", day({ tMax: 15.2 }))).toEqual([]);
  });
  it("im Absatz zählt der Höchstwert der eigenen Stadt", () => {
    const d = day();
    d.cities[7] = { ...d.cities[7], tMax: 12 }; // nur Graz
    expect(wordRuleWarnings("Lead: mild in Graz.\n\nSteiermark\nMild bei 12 Grad.", d)).toEqual([]);
    expect(wordRuleWarnings("Wien\nMild bei 6 Grad.", d)).toEqual([
      "Absatz Wien: „mild“ passt nicht zu den Fakten (Höchstwert unter 10 Grad).",
    ]);
  });
  it("„Milch“ oder „Familie“ lösen nichts aus", () => {
    expect(wordRuleWarnings("Familie mit Milch", day())).toEqual([]);
  });
});

describe("Regel-Entwurf: Stilregeln", () => {
  it("keine Ziffern-Anzahlen, keine Nullwerte, keine Bewertungen", async () => {
    const forecastJson = (await import("../../weather/__fixtures__/forecast.json")).default;
    const { aggregateForecast } = await import("../../weather/aggregate");
    const { parseForecast } = await import("../../weather/fetchForecast");
    const { generateRuleDraft, draftToText, dayWords } = await import("../ruleDraft");
    const zero = day({ sunHours: 0, precipMm: 0, tMax: 3 });
    const days = [...aggregateForecast(parseForecast(forecastJson)).days, zero];
    days.forEach((dd, i) => {
      const draft = generateRuleDraft(dd, dayWords(dd.date, Math.min(i, 2)));
      for (const f of ["article", "push", "social"] as const) {
        const t = draftToText(draft, f);
        expect(t).not.toMatch(/\d+ Landeshauptstädte/);
        expect(t).not.toMatch(/(^|[^\d,])0 (mm|Stunden|Sonnenstunden)/);
        expect(t).not.toMatch(/\bmild|frühling|eisig/i);
      }
    });
  });
});

describe("Wortregel Sturm erfasst auch „stürmisch“", () => {
  it("warnt bei „stürmisch“ ohne Sturmböen", () => {
    expect(wordRuleWarnings("Stürmisch wird es in Wien.", day())).toHaveLength(1);
    expect(wordRuleWarnings("Stürmisch in Wien.", day({ gustMaxKmh: 90 }))).toEqual([]);
  });
});

describe("Wortregel Tageszeit", () => {
  it("warnt bei erfundenen Tageszeiten, nicht bei „Morgen“ als Tag", () => {
    expect(wordRuleWarnings("Klagenfurt hat in der Früh minus 5 Grad.", day())).toHaveLength(1);
    expect(wordRuleWarnings("In Innsbruck am Morgen minus 2 Grad.", day())).toHaveLength(1);
    expect(wordRuleWarnings("Morgen, Samstag, bis 7 Grad. Tagsüber trocken.", day())).toEqual([]);
  });
});
