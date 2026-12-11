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
