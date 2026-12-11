import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { aggregateForecast, viennaParts, type DayFacts } from "../weather/aggregate";
import type { ForecastData } from "../weather/fetchForecast";
import { dayWords, generateRuleDraft, type Draft } from "../text/ruleDraft";
import { generateWithClaude, type ClaudeClient } from "../claude/generate";

/** Ereignisse, die die API-Route als NDJSON an den Browser streamt. */
export type DraftEvent =
  | { type: "start"; source: "claude"; model: string }
  | { type: "delta"; text: string }
  | { type: "retry"; reason: string }
  | {
      type: "done";
      source: "claude" | "rule";
      draft: Draft;
      model?: string;
      /** Hinweis für die Redaktion, warum der Regel-Entwurf kam o. Ä. */
      notice?: string;
    };

function daysBetween(a: string, b: string): number {
  const t = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** Sucht den Tag in den Prognosedaten; nur heute bis übermorgen (Wiener Zeit). */
export function resolveDay(
  data: ForecastData,
  date: string,
  now = Date.now(),
): { day: DayFacts; offset: number } | null {
  const offset = daysBetween(viennaParts(now).date, date);
  if (offset < 0 || offset > 2) return null;
  const day = aggregateForecast(data).days.find((d) => d.date === date);
  return day ? { day, offset } : null;
}

/** Übersetzt SDK-Fehler in einen verständlichen Hinweis für die Redaktion. */
export function claudeErrorNotice(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return "Der Anthropic-API-Key wurde abgelehnt – Regel-Entwurf angezeigt.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "Claude ist gerade ausgelastet (Limit beim Anbieter) – Regel-Entwurf angezeigt.";
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "Claude ist nicht erreichbar – Regel-Entwurf angezeigt.";
  }
  if (err instanceof Anthropic.APIError) {
    return `Claude meldet einen Fehler (${err.status ?? "unbekannt"}) – Regel-Entwurf angezeigt.`;
  }
  return "Beim Schreiben mit Claude ist ein Fehler aufgetreten – Regel-Entwurf angezeigt.";
}

/**
 * Schreibt den Entwurf: mit Claude, wenn ein Client da ist, sonst (oder bei jedem
 * Fehlschlag) mit dem Regel-Generator. Liefert die Ereignisse über `emit`.
 */
export async function runDraft(opts: {
  day: DayFacts;
  offset: number;
  client: ClaudeClient | null;
  model: string;
  emit: (e: DraftEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { day, offset, client, model, emit, signal } = opts;
  const words = dayWords(day.date, offset);
  const rule = () => generateRuleDraft(day, words);

  if (!client) {
    emit({
      type: "done",
      source: "rule",
      draft: rule(),
      notice: "Kein KI-Key hinterlegt – Regel-Entwurf angezeigt.",
    });
    return;
  }

  emit({ type: "start", source: "claude", model });
  try {
    const out = await generateWithClaude({
      client,
      model,
      day,
      words,
      signal,
      onText: (text) => emit({ type: "delta", text }),
      onRetry: (reason) => emit({ type: "retry", reason }),
    });
    if (out.ok) {
      emit({
        type: "done",
        source: "claude",
        draft: out.draft,
        model: out.model,
        notice: out.usedFallbackModel ? `Entwurf vom Ersatzmodell ${out.model}.` : undefined,
      });
    } else {
      emit({
        type: "done",
        source: "rule",
        draft: rule(),
        notice:
          out.reason === "refusal"
            ? "Claude hat die Anfrage abgelehnt – Regel-Entwurf angezeigt."
            : "Claude-Antwort ungültig – Regel-Entwurf angezeigt.",
      });
    }
  } catch (err) {
    console.error("Claude-Aufruf fehlgeschlagen:", safeErrorText(err));
    emit({ type: "done", source: "rule", draft: rule(), notice: claudeErrorNotice(err) });
  }
}

/** Fehlertext fürs Log – ohne Geheimnisse (Keys können in SDK-Fehlermeldungen landen). */
export function safeErrorText(err: unknown): string {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return raw
    .replace(/sk-ant-[A-Za-z0-9_\-*.]+/g, "sk-ant-…")
    .replace(/(Bearer|x-api-key)\s+\S+/gi, "$1 …")
    .slice(0, 300);
}
