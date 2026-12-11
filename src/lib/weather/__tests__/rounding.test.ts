import { describe, expect, it } from "vitest";
import {
  fmt,
  formatNumber,
  msToKmh,
  roundGust,
  roundPrecip,
  roundSnowLine,
  roundSun,
  roundTemp,
  secondsToHours,
} from "../rounding";

describe("Umrechnungen", () => {
  it("m/s → km/h", () => {
    expect(msToKmh(10)).toBeCloseTo(36, 9);
    expect(msToKmh(20.8)).toBeCloseTo(74.88, 9);
  });
  it("Sekunden → Stunden", () => {
    expect(secondsToHours(3600)).toBe(1);
    expect(secondsToHours(5400)).toBe(1.5);
  });
});

describe("Rundungsregeln", () => {
  it("Temperatur auf ganze Grad, ohne -0", () => {
    expect(roundTemp(2.5)).toBe(3);
    expect(roundTemp(-2.6)).toBe(-3);
    expect(Object.is(roundTemp(-0.4), 0)).toBe(true);
  });
  it("Niederschlag: ab 1 mm ganzzahlig, darunter eine Kommastelle", () => {
    expect(roundPrecip(0.04)).toBe(0);
    expect(roundPrecip(0.26)).toBe(0.3);
    expect(roundPrecip(0.96)).toBe(1);
    expect(roundPrecip(1.4)).toBe(1);
    expect(roundPrecip(12.5)).toBe(13);
  });
  it("Sonne auf ganze Stunden, Böen auf 5 km/h, Schneefallgrenze auf 100 m", () => {
    expect(roundSun(3.49)).toBe(3);
    expect(roundGust(72.4)).toBe(70);
    expect(roundGust(72.5)).toBe(75);
    expect(roundSnowLine(849)).toBe(800);
    expect(roundSnowLine(850)).toBe(900);
  });
});

describe("Zahlenformat (de-AT)", () => {
  it("Dezimalkomma und Tausenderpunkt", () => {
    expect(formatNumber(0.3, 1)).toBe("0,3");
    expect(formatNumber(1400)).toBe("1.400");
    expect(formatNumber(-3)).toBe("-3");
    expect(formatNumber(-0.01, 1)).toBe("0,0");
    expect(formatNumber(1234567)).toBe("1.234.567");
  });
  it("formatiert Fakten mit Einheit", () => {
    expect(fmt.temp(-2.6)).toBe("-3 °C");
    expect(fmt.precip(0.26)).toBe("0,3 mm");
    expect(fmt.precip(0.02)).toBe("0 mm");
    expect(fmt.precip(12.5)).toBe("13 mm");
    expect(fmt.sun(5400 / 3600)).toBe("2 h");
    expect(fmt.gust(msToKmh(21.9))).toBe("80 km/h");
    expect(fmt.snowLine(1462.3)).toBe("1.500 m");
  });
});
