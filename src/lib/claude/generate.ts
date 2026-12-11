import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { DayFacts } from "../weather/aggregate";
import type { DayWords, Draft } from "../text/ruleDraft";
import { buildUserMessage, SYSTEM_PROMPT } from "./prompt";
import { claudeDraftSchema, describeIssues, DRAFT_JSON_SCHEMA, toDraft } from "./schema";

export const DEFAULT_MODEL = "claude-sonnet-5-5";

/** Modelle, die den serverseitigen Refusal-Fallback `fallbacks: "default"` kennen. */
const FALLBACK_MODELS = new Set([
  "claude-sonnet-5-5",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-1",
  "claude-fable-5-2",
]);

export function claudeModel(): string {
  return process.env.CLAUDE_MODEL?.trim() || DEFAULT_MODEL;
}

/** Der Teil des SDK-Clients, den wir brauchen – so lässt er sich in Tests ersetzen. */
export type ClaudeClient = Pick<Anthropic, "beta">;

export type ClaudeOutcome =
  | { ok: true; draft: Draft; model: string; attempts: number; usedFallbackModel: boolean }
  | { ok: false; reason: "invalid" | "refusal"; detail: string; attempts: number };

export interface GenerateOptions {
  client: ClaudeClient;
  model: string;
  day: DayFacts;
  words: DayWords;
  /** Gestreamte Text-Deltas (Roh-JSON) */
  onText?: (delta: string) => void;
  /** Wird vor dem zweiten Versuch aufgerufen */
  onRetry?: (reason: string) => void;
  signal?: AbortSignal;
}

const MAX_ATTEMPTS = 2;

/**
 * Lässt Claude den Entwurf schreiben. Ungültige Antworten (kein JSON, Schema verletzt,
 * abgeschnitten) werden genau einmal neu angefordert; danach `ok: false`, und der
 * Aufrufer zeigt den Regel-Entwurf. API-Fehler (Netz, Key, Limit) werden geworfen.
 */
export async function generateWithClaude(opts: GenerateOptions): Promise<ClaudeOutcome> {
  const { client, model, day, words, onText, onRetry, signal } = opts;
  let retryHint: string | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (attempt > 1) onRetry?.(retryHint ?? "ungültige Antwort");

    // Jeder Versuch ist eine frische Einzelanfrage (kein Replay der alten Antwort).
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: 16_000,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: buildUserMessage(day, words, retryHint) }],
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema: DRAFT_JSON_SCHEMA as unknown as Record<string, unknown> },
        },
        ...(FALLBACK_MODELS.has(model)
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      { signal },
    );

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        onText?.(event.delta.text);
      }
    }
    const message = await stream.finalMessage();

    // stop_reason prüfen, bevor der Inhalt gelesen wird
    if (message.stop_reason === "refusal") {
      return {
        ok: false,
        reason: "refusal",
        detail: "Claude hat die Anfrage abgelehnt.",
        attempts: attempt,
      };
    }
    if (message.stop_reason === "max_tokens") {
      retryHint = "die Antwort war zu lang und wurde abgeschnitten";
      continue;
    }

    const text = message.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("");

    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      retryHint = "die Antwort war kein gültiges JSON";
      continue;
    }
    const parsed = claudeDraftSchema.safeParse(json);
    if (!parsed.success) {
      retryHint = describeIssues(parsed.error);
      continue;
    }
    const usedFallbackModel = (message.usage.iterations ?? []).some(
      (it: { type?: string }) => it.type === "fallback_message",
    );
    return { ok: true, draft: toDraft(parsed.data), model: message.model, attempts: attempt, usedFallbackModel };
  }

  return { ok: false, reason: "invalid", detail: retryHint ?? "ungültige Antwort", attempts: MAX_ATTEMPTS };
}
