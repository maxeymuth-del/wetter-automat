/**
 * Zugangscode für die Live-Demo. Wer den Code aus ACCESS_CODE kennt, bekommt ein
 * httpOnly-Cookie mit einem HMAC-Token (Web Crypto). Der Code selbst steht nie im Cookie;
 * wird er geändert, sind alle alten Cookies ungültig.
 *
 * Ohne ACCESS_CODE: in der Entwicklung offen, in Produktion gesperrt (fail closed).
 */

export const ACCESS_COOKIE = "wa_zugang";
/** 30 Tage */
export const ACCESS_MAX_AGE_SEC = 60 * 60 * 24 * 30;
/** Bremse gegen Durchprobieren: Versuche pro IP im Zeitfenster */
export const ACCESS_ATTEMPTS = 10;
export const ACCESS_WINDOW_MS = 15 * 60 * 1000;

const TOKEN_MESSAGE = "wetter-automat-zugang-v1";
const enc = new TextEncoder();

export type AccessMode = "open" | "locked" | "misconfigured";

type Env = Record<string, string | undefined>;

export function accessCode(env: Env = process.env): string | null {
  const c = env.ACCESS_CODE?.trim();
  return c ? c : null;
}

export function accessMode(env: Env = process.env): AccessMode {
  if (accessCode(env)) return "locked";
  return env.NODE_ENV === "production" ? "misconfigured" : "open";
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Zeitkonstanter Vergleich gleich langer Strings. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Token im Cookie – abgeleitet aus dem Code, verrät ihn aber nicht. */
export function accessToken(code: string): Promise<string> {
  return hmacHex(code, TOKEN_MESSAGE);
}

/** Prüft eine Eingabe gegen den Code. Beide Seiten werden erst gehasht (gleiche Länge). */
export async function codeMatches(input: string, code: string): Promise<boolean> {
  const [a, b] = await Promise.all([hmacHex(code, `eingabe:${input.trim()}`), hmacHex(code, `eingabe:${code}`)]);
  return safeEqual(a, b);
}

export async function hasAccess(cookieValue: string | undefined, code: string): Promise<boolean> {
  if (!cookieValue) return false;
  return safeEqual(cookieValue, await accessToken(code));
}

/** Nur eigene Pfade als Ziel nach dem Login (kein offener Redirect). */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/";
  }
  if (next.startsWith("/zugang")) return "/";
  return next;
}
