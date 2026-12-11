/**
 * Einfache Rate-Limitierung im Speicher: höchstens `limit` Anfragen pro Schlüssel (IP)
 * im gleitenden Zeitfenster. Für die öffentliche Demo gedacht – auf Vercel hat jede
 * Server-Instanz ihren eigenen Speicher, das Limit gilt also pro Instanz.
 */
export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  /** Sekunden bis zur nächsten freien Anfrage (nur bei ok = false sinnvoll) */
  retryAfterSec: number;
}

export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return function check(key: string, now = Date.now()): RateLimitResult {
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return { ok: false, remaining: 0, retryAfterSec: Math.ceil((recent[0] + windowMs - now) / 1000) };
    }
    recent.push(now);
    hits.set(key, recent);
    // Speicher klein halten
    if (hits.size > 10_000) {
      for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
    }
    return { ok: true, remaining: limit - recent.length, retryAfterSec: 0 };
  };
}

/** Erste IP aus x-forwarded-for (von Vercel gesetzt), sonst x-real-ip. */
export function clientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return headers.get("x-real-ip")?.trim() || "unbekannt";
}

export const CLAUDE_LIMIT_PER_HOUR = 10;
export const claudeRateLimit = createRateLimiter(CLAUDE_LIMIT_PER_HOUR, 60 * 60 * 1000);
