import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACCESS_ATTEMPTS,
  ACCESS_COOKIE,
  ACCESS_MAX_AGE_SEC,
  ACCESS_WINDOW_MS,
  accessCode,
  accessMode,
  accessToken,
  codeMatches,
} from "@/lib/server/access";
import { clientIp, createRateLimiter } from "@/lib/server/rateLimit";

const bodySchema = z.object({ code: z.string().max(200) });
const attempts = createRateLimiter(ACCESS_ATTEMPTS, ACCESS_WINDOW_MS);

function jsonError(status: number, code: string, message: string, headers?: HeadersInit) {
  return NextResponse.json({ code, message }, { status, headers });
}

/** POST /api/zugang  { code } – setzt bei richtigem Code das Zugangs-Cookie. */
export async function POST(request: Request) {
  const mode = accessMode();
  if (mode === "open") return NextResponse.json({ ok: true });
  if (mode === "misconfigured") {
    return jsonError(503, "access_not_configured", "Zugangscode nicht konfiguriert. Bitte ACCESS_CODE setzen.");
  }

  const limit = attempts(clientIp(request.headers));
  if (!limit.ok) {
    return jsonError(429, "too_many_attempts", "Zu viele Versuche. Bitte in 15 Minuten erneut probieren.", {
      "Retry-After": String(limit.retryAfterSec),
    });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  const code = accessCode()!;
  if (!parsed.success || !(await codeMatches(parsed.data.code, code))) {
    return jsonError(401, "wrong_code", "Code stimmt nicht.");
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCESS_COOKIE, await accessToken(code), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ACCESS_MAX_AGE_SEC,
  });
  return res;
}

/** DELETE /api/zugang – Abmelden. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCESS_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
