import { describe, expect, it } from "vitest";
import { clientIp, createRateLimiter } from "../rateLimit";

describe("Rate-Limit", () => {
  it("erlaubt 10 Anfragen pro Stunde und sperrt die 11.", () => {
    const check = createRateLimiter(10, 3_600_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 10; i++) expect(check("1.2.3.4", t0 + i).ok).toBe(true);
    const eleventh = check("1.2.3.4", t0 + 10);
    expect(eleventh.ok).toBe(false);
    expect(eleventh.retryAfterSec).toBe(3600);
    expect(check("5.6.7.8", t0 + 10).ok).toBe(true); // andere IP
    expect(check("1.2.3.4", t0 + 3_600_000).ok).toBe(true); // nach einer Stunde wieder frei
  });
  it("nimmt die erste IP aus x-forwarded-for", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers({ "x-real-ip": "8.8.8.8" }))).toBe("8.8.8.8");
    expect(clientIp(new Headers())).toBe("unbekannt");
  });
});
