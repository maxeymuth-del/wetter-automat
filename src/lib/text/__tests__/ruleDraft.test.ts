import { describe, expect, it } from "vitest";
import forecastJson from "../../weather/__fixtures__/forecast.json";
import { aggregateForecast, type CityDayFacts, type DayFacts } from "../../weather/aggregate";
import { CITIES } from "../../weather/cities";
import { allowedNumbers } from "../../weather/facts";
import { parseForecast } from "../../weather/fetchForecast";
import { checkNumbers } from "../numberCheck";
import {
  PUSH_MAX,
  SOCIAL_MAX,
  dayWords,
  draftToText,
  generateRuleDraft,
  type DraftFormat,
} from "../ruleDraft";

const FORMATS: DraftFormat[] = ["article", "push", "social"];

function city(i: number, over: Partial<CityDayFacts> = {}): CityDayFacts {
  return {
    city: CITIES[i],
    tMin: 2,
    tMax: 6,
    precipMm: 0,
    snowMm: 0,
    sunHours: 3,
    gustMaxKmh: 30,
    snowLineMinM: null,
    cloudMeanPct: 50,
    ...over,
  };
}

function day(over: (i: number) => Partial<CityDayFacts> = () => ({}), extra: Partial<DayFacts> = {}): DayFacts {
  return {
    date: "2026-12-12",
    hours: 24,
    hoursInDay: 24,
    partial: false,
    fromHour: 0,
    untilHour: 24,
    cities: CITIES.map((_, i) => city(i, over(i))),
    ...extra,
  };
}

const W = dayWords("2026-12-12", 1);

function allText(d: DayFacts) {
  const draft = generateRuleDraft(d, W);
  return { draft, text: FORMATS.map((f) => draftToText(draft, f)).join("\n") };
}

describe("Regel-Entwurf mit echter GeoSphere-Antwort", () => {
  const agg = aggregateForecast(parseForecast(forecastJson));

  it.each(agg.days.map((d, i) => [d.date, i] as const))(
    "%s: alle Formate bestehen den Zahlen-Abgleich zu 100 %%",
    (_, i) => {
      const d = agg.days[i];
      const draft = generateRuleDraft(d, dayWords(d.date, i));
      for (const f of FORMATS) {
        const r = checkNumbers(draftToText(draft, f), allowedNumbers(d));
        expect(r.mismatches.map((m) => m.raw)).toEqual([]);
      }
      expect(draft.paragraphs).toHaveLength(9);
      expect(draft.headline).toMatch(/\d/);
      expect(draft.push.length).toBeLessThanOrEqual(PUSH_MAX);
      expect(draft.social.length).toBeLessThanOrEqual(SOCIAL_MAX);
    },
  );

  it("nennt Teil-Tage im Lead", () => {
    expect(generateRuleDraft(agg.days[0], dayWords(agg.days[0].date, 0)).lead).toContain("ab 7 Uhr");
    expect(generateRuleDraft(agg.days[2], dayWords(agg.days[2].date, 2)).lead).toContain("bis 16 Uhr");
    expect(generateRuleDraft(agg.days[1], dayWords(agg.days[1].date, 1)).lead).not.toMatch(/Uhr/);
  });

  it("schreibt nicht neun gleiche Absätze", () => {
    const d = generateRuleDraft(agg.days[1], W);
    const starts = new Set(d.paragraphs.map((p) => p.text.replace(/[\d,.-]+/g, "#").split(" ").slice(0, 3).join(" ")));
    expect(starts.size).toBeGreaterThan(2);
  });
});

describe("Regel-Entwurf: Wortregeln", () => {
  it("„Sturm“ erst ab 75,0 km/h (ungerundet)", () => {
    const below = allText(day((i) => (i === 0 ? { gustMaxKmh: 74.9 } : {})));
    expect(below.text).not.toMatch(/sturm/i);
    expect(below.text).toContain("75 km/h"); // gerundet trotzdem 75
    const at = allText(day((i) => (i === 0 ? { gustMaxKmh: 75 } : {})));
    expect(at.text).toMatch(/Sturm/);
    expect(at.draft.headline).toContain("Sturmböen bis 75 km/h");
  });

  it("„Schnee“ nur bei Schneefall in den Daten", () => {
    const none = allText(day(() => ({ precipMm: 4, snowMm: 0, snowLineMinM: 300 })));
    expect(none.text).not.toMatch(/schne/i);
    const one = allText(day((i) => (i === 4 ? { precipMm: 4, snowMm: 2.4, snowLineMinM: 340, tMax: 1 } : {})));
    expect(one.draft.headline).toBe("Morgen Schnee in Innsbruck – Höchstwerte 1 bis 6 Grad");
    expect(one.draft.paragraphs[4].text).toContain("rund 300 m über Grund");
    expect(one.draft.push).toBe("Morgen Schnee in Innsbruck – Höchstwerte 1 bis 6 Grad.");
  });

  it("Schnee-Schwelle 1 mm: darunter nur „vereinzelt Schneeflocken“, nie in Schlagzeile oder Push", () => {
    const below = allText(day((i) => (i === 2 ? { precipMm: 2, snowMm: 0.99, snowLineMinM: 200 } : {})));
    expect(below.draft.headline).not.toMatch(/schnee/i);
    expect(below.draft.push).not.toMatch(/schnee/i);
    expect(below.draft.paragraphs[2].text).toContain("Vereinzelt sind Schneeflocken dabei.");
    expect(below.draft.paragraphs[2].text).not.toMatch(/Schneefallgrenze|Schneemenge/);
    expect(below.draft.lead).toContain("Vereinzelt Schneeflocken gibt es in Linz.");
    const at = allText(day((i) => (i === 2 ? { precipMm: 2, snowMm: 1, snowLineMinM: 200 } : {})));
    expect(at.draft.headline).toMatch(/Schnee in Linz/);
    // Spur ohne nennenswerten Niederschlag
    const trace = allText(day(() => ({ precipMm: 0.02, snowMm: 0.01 })));
    expect(trace.draft.paragraphs[0].text).toContain("Bis auf vereinzelte Schneeflocken bleibt es trocken.");
  });

  it("schreibt die Anzahl der Landeshauptstädte aus und besteht den Zahlen-Abgleich", () => {
    const d = day((i) => (i < 3 ? { precipMm: 5, snowMm: 1.5 } : {}));
    const { draft, text } = allText(d);
    expect(draft.headline).toBe("Morgen Schnee in drei Landeshauptstädten – Höchstwerte um 6 Grad");
    expect(checkNumbers(text, allowedNumbers(d)).ok).toBe(true);
    // falsche Anzahl wird erkannt
    expect(checkNumbers("Schnee in vier Landeshauptstädten", allowedNumbers(d)).ok).toBe(false);
  });

  it("„Glätte“ nur bei Tiefstwert unter 0 °C und Niederschlag", () => {
    const frostDry = allText(day(() => ({ tMin: -3, precipMm: 0 })));
    expect(frostDry.text).not.toMatch(/glatt|glätte/i);
    const coldWet = allText(day((i) => (i === 6 ? { tMin: -1, precipMm: 1.2 } : {})));
    expect(coldWet.text).toMatch(/glatt/i);
    const zeroWet = allText(day(() => ({ tMin: 0, precipMm: 3 })));
    expect(zeroWet.text).not.toMatch(/glatt/i);
  });

  it("schreibt Minusgrade aus und besteht den Zahlen-Abgleich", () => {
    const d = day((i) => ({ tMin: -4.6 + i, tMax: 1.2 + i, precipMm: i * 0.7, sunHours: i }));
    const { text } = allText(d);
    expect(text).toContain("minus 5");
    expect(checkNumbers(text, allowedNumbers(d)).mismatches).toEqual([]);
  });

  it("kennzeichnet einen Teil-Tag", () => {
    const d = day(() => ({}), { partial: true, hours: 16, untilHour: 16 });
    const { draft, text } = allText(d);
    expect(draft.lead).toContain("Die Prognose reicht bis 16 Uhr.");
    expect(checkNumbers(text, allowedNumbers(d)).ok).toBe(true);
  });
});

describe("Regel-Entwurf: Längen", () => {
  it("hält Push ≤ 110 und Social ≤ 200 Zeichen auch bei langen Werten ein", () => {
    const d = day((i) => ({ gustMaxKmh: 110 + i, precipMm: 30 + i, snowMm: 12, tMin: -12, tMax: -1 }));
    const draft = generateRuleDraft(d, dayWords("2026-12-12", 2));
    expect(draft.push.length).toBeLessThanOrEqual(PUSH_MAX);
    expect(draft.social.length).toBeLessThanOrEqual(SOCIAL_MAX);
    expect(draft.push).toMatch(/\d/);
  });
});

describe("dayWords", () => {
  it("heute, morgen, sonst Wochentag", () => {
    expect(dayWords("2026-12-11", 0).start).toBe("Heute");
    expect(dayWords("2026-12-12", 1).inline).toBe("morgen");
    expect(dayWords("2026-12-13", 2).inline).toBe("am Sonntag");
    expect(dayWords("2026-12-13", null).start).toBe("Am Sonntag");
  });
});

describe("Schneefallgrenze in der Faktentabelle", () => {
  it("entfällt, wenn der Niederschlag gerundet 0 mm ist", async () => {
    const { roundFacts } = await import("../../weather/facts");
    expect(roundFacts(city(0, { precipMm: 0.02, snowLineMinM: 420 })).snowLine).toBeNull();
    expect(roundFacts(city(0, { precipMm: 0.3, snowLineMinM: 420 })).snowLine).toBe(400);
  });
});
