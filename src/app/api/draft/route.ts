import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { claudeModel } from "@/lib/claude/generate";
import { claudeRateLimit, clientIp, CLAUDE_LIMIT_PER_HOUR } from "@/lib/server/rateLimit";
import { resolveDay, runDraft, type DraftEvent } from "@/lib/server/draftService";
import { loadForecast } from "@/lib/weather/server";

// Läuft in der Node.js-Runtime (Standard; mit Cache Components darf "runtime" nicht gesetzt werden).
export const maxDuration = 120;

const bodySchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });

function jsonError(status: number, code: string, message: string, headers?: HeadersInit) {
  return Response.json({ code, message }, { status, headers });
}

/**
 * POST /api/draft  { date: "YYYY-MM-DD" }
 * Holt die Fakten selbst (nie vom Browser übernommen) und streamt NDJSON-Ereignisse.
 * Der API-Key bleibt hier auf dem Server.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "bad_request", "Ungültige Anfrage: Datum fehlt.");

  let forecast;
  try {
    forecast = await loadForecast();
  } catch {
    return jsonError(503, "geosphere", "Die Prognose von GeoSphere Austria ist gerade nicht erreichbar.");
  }
  const resolved = resolveDay(forecast.data, parsed.data.date);
  if (!resolved) {
    return jsonError(404, "no_day", "Für diesen Tag liegen keine Prognosedaten vor. Bitte die Seite neu laden.");
  }

  // Nur das erste Wort: schützt vor mitkopierten Leerzeichen oder Folgezeilen im Vercel-Feld
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim().split(/\s+/)[0] ?? "";
  const hasKey = Boolean(apiKey);
  if (hasKey) {
    const limit = claudeRateLimit(clientIp(request.headers));
    if (!limit.ok) {
      return jsonError(
        429,
        "rate_limit",
        `${CLAUDE_LIMIT_PER_HOUR} Entwürfe pro Stunde – bitte später erneut oder Regel-Entwurf nutzen.`,
        { "Retry-After": String(limit.retryAfterSec) },
      );
    }
  }

  const client = hasKey ? new Anthropic({ apiKey, maxRetries: 1, timeout: 90_000 }) : null;
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (e: DraftEvent) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          // Browser hat die Verbindung geschlossen
        }
      };
      await runDraft({ ...resolved, client, model: claudeModel(), emit, signal: request.signal });
      try {
        controller.close();
      } catch {}
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
