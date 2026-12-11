import { describe, expect, it } from "vitest";
import { accessMode, accessToken, codeMatches, hasAccess, safeEqual, safeNext } from "../access";

describe("Zugangscode", () => {
  it("Modus: offen in Entwicklung, gesperrt mit Code, fail closed in Produktion", () => {
    expect(accessMode({ NODE_ENV: "development" })).toBe("open");
    expect(accessMode({ NODE_ENV: "production" })).toBe("misconfigured");
    expect(accessMode({ NODE_ENV: "production", ACCESS_CODE: "  " })).toBe("misconfigured");
    expect(accessMode({ NODE_ENV: "development", ACCESS_CODE: "abc" })).toBe("locked");
    expect(accessMode({ NODE_ENV: "production", ACCESS_CODE: "abc" })).toBe("locked");
  });

  it("richtiger und falscher Code", async () => {
    expect(await codeMatches("test1234", "test1234")).toBe(true);
    expect(await codeMatches(" test1234 ", "test1234")).toBe(true);
    expect(await codeMatches("test1235", "test1234")).toBe(false);
    expect(await codeMatches("", "test1234")).toBe(false);
  });

  it("Cookie: gültig, manipuliert, fehlend, nach Codewechsel ungültig", async () => {
    const token = await accessToken("test1234");
    expect(token).not.toContain("test1234");
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(await hasAccess(token, "test1234")).toBe(true);
    expect(await hasAccess(token.slice(0, -1) + (token.endsWith("0") ? "1" : "0"), "test1234")).toBe(false);
    expect(await hasAccess("test1234", "test1234")).toBe(false);
    expect(await hasAccess(undefined, "test1234")).toBe(false);
    expect(await hasAccess(token, "neuerCode")).toBe(false);
  });

  it("safeEqual und safeNext", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
    expect(safeNext("/?x=1")).toBe("/?x=1");
    expect(safeNext("https://evil.example")).toBe("/");
    expect(safeNext("//evil.example")).toBe("/");
    expect(safeNext("/\\evil.example")).toBe("/");
    expect(safeNext("/zugang")).toBe("/");
    expect(safeNext(undefined)).toBe("/");
  });
});
