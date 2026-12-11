import { describe, expect, it } from "vitest";
import { checkNumbers, extractNumbers, segmentText } from "../numberCheck";

const values = (t: string) => extractNumbers(t).map((n) => n.value);

describe("extractNumbers", () => {
  it("liest Dezimalkomma und Tausenderpunkt", () => {
    expect(values("0,3 mm Regen, Schneefallgrenze 1.400 m")).toEqual([0.3, 1400]);
    expect(values("1.234.567 und 12,5")).toEqual([1234567, 12.5]);
  });
  it("erkennt Minus als Zeichen und als Wort", () => {
    expect(values("-3 Grad, −4 Grad, minus 5 Grad, Minus 6")).toEqual([-3, -4, -5, -6]);
  });
  it("liest Bereiche als zwei positive Zahlen", () => {
    expect(values("2 bis 5 Grad")).toEqual([2, 5]);
    expect(values("2–5 Grad")).toEqual([2, 5]);
    expect(values("2-5 Grad")).toEqual([2, 5]);
    expect(values("zwischen minus 2 und 3 Grad")).toEqual([-2, 3]);
  });
  it("liest Uhrzeiten und Datum", () => {
    expect(values("Werte bis 16 Uhr, Samstag, 12. Dezember")).toEqual([16, 12]);
  });
  it("liest ausgeschriebene Anzahlen als ganze Wörter", () => {
    expect(values("Schnee in drei Landeshauptstädten, Sonne in Neun")).toEqual([3, 9]);
    expect(values("Achtung, Elfen und Dreiecke")).toEqual([]);
    expect(values("In zwei Städten 5 mm")).toEqual([2, 5]);
  });
  it("ignoriert Ziffern in Wörtern", () => {
    expect(values("B17 und A1")).toEqual([]);
  });
  it("liefert Positionen inklusive Vorzeichen", () => {
    const [t] = extractNumbers("Tief minus 3 Grad");
    expect(t).toMatchObject({ start: 5, end: 12, raw: "minus 3" });
  });
  it("macht aus „-0“ eine 0", () => {
    expect(Object.is(values("-0 Grad")[0], 0)).toBe(true);
  });
});

describe("checkNumbers", () => {
  const allowed = [-3, 0.3, 5, 8, 80, 1400];
  it("akzeptiert Zahlen aus der Tabelle", () => {
    const r = checkNumbers("Zwischen minus 3 und 8 Grad, 0,3 mm, Böen bis 80 km/h, 1.400 m.", allowed);
    expect(r.ok).toBe(true);
    expect(r.tokens).toHaveLength(5);
  });
  it("meldet Abweichungen mit Position", () => {
    const text = "Bis 9 Grad und 0,4 mm.";
    const r = checkNumbers(text, allowed);
    expect(r.ok).toBe(false);
    expect(r.mismatches.map((m) => m.raw)).toEqual(["9", "0,4"]);
    expect(text.slice(r.mismatches[0].start, r.mismatches[0].end)).toBe("9");
  });
  it("unterscheidet 3 und minus 3", () => {
    expect(checkNumbers("3 Grad", allowed).ok).toBe(false);
    expect(checkNumbers("-3 Grad", allowed).ok).toBe(true);
  });
  it("Text ohne Zahlen ist ok", () => {
    expect(checkNumbers("Es bleibt trocken.", allowed).ok).toBe(true);
  });
});

describe("segmentText", () => {
  it("zerlegt den Text verlustfrei", () => {
    const text = "Bis 9 Grad, sonst 8.";
    const segs = segmentText(text, checkNumbers(text, [8]).tokens);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.filter((s) => s.kind === "bad").map((s) => s.text)).toEqual(["9"]);
    expect(segs.filter((s) => s.kind === "ok").map((s) => s.text)).toEqual(["8"]);
  });
});
