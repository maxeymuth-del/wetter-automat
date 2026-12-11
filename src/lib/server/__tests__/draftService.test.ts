import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import forecastJson from "../../weather/__fixtures__/forecast.json";
import { parseForecast } from "../../weather/fetchForecast";
import { fakeClient } from "../../claude/__tests__/fakeClient";
import { resolveDay, runDraft, type DraftEvent } from "../draftService";

const data = parseForecast(forecastJson);
// „Jetzt“ = 11.12.2026, 10 Uhr Wien
const NOW = Date.parse("2026-12-11T09:00Z");
const { day, offset } = resolveDay(data, "2026-12-12", NOW)!;

async function run(client: ReturnType<typeof fakeClient>["client"] | null) {
  const events: DraftEvent[] = [];
  await runDraft({ day, offset, client, model: "claude-sonnet-5-5", emit: (e) => events.push(e) });
  return events;
}

describe("resolveDay", () => {
  it("nimmt nur heute bis übermorgen", () => {
    expect(resolveDay(data, "2026-12-11", NOW)?.offset).toBe(0);
    expect(resolveDay(data, "2026-12-13", NOW)?.offset).toBe(2);
    expect(resolveDay(data, "2026-12-10", NOW)).toBeNull();
    expect(resolveDay(data, "2026-12-14", NOW)).toBeNull();
  });
});

describe("runDraft", () => {
  it("ohne Key: Regel-Entwurf mit Hinweis", async () => {
    const events = await run(null);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "done", source: "rule", notice: "Kein KI-Key hinterlegt – Regel-Entwurf angezeigt." });
  });

  it("2× ungültige Claude-Antwort: Regel-Entwurf mit Hinweis", async () => {
    const events = await run(fakeClient([{ text: "x" }, { text: "y" }]).client);
    expect(events.map((e) => e.type)).toEqual(["start", "delta", "retry", "delta", "done"]);
    expect(events.at(-1)).toMatchObject({ source: "rule", notice: "Claude-Antwort ungültig – Regel-Entwurf angezeigt." });
  });

  it("Refusal: Regel-Entwurf mit Hinweis", async () => {
    const events = await run(fakeClient([{ text: "", stop_reason: "refusal" }]).client);
    expect(events.at(-1)).toMatchObject({ source: "rule", notice: expect.stringContaining("abgelehnt") });
  });

  it.each([
    [new Anthropic.APIConnectionError({ message: "down" }), "nicht erreichbar"],
    [new Anthropic.AuthenticationError(401, undefined, "bad key", new Headers()), "API-Key wurde abgelehnt"],
    [new Anthropic.RateLimitError(429, undefined, "slow", new Headers()), "ausgelastet"],
  ])("SDK-Fehler %s → verständlicher Hinweis", async (err, text) => {
    const events = await run(fakeClient([err]).client);
    expect(events.at(-1)).toMatchObject({ type: "done", source: "rule", notice: expect.stringContaining(text) });
  });
});

describe("safeErrorText", () => {
  it("entfernt Keys aus Fehlermeldungen", async () => {
    const { safeErrorText } = await import("../draftService");
    const t = safeErrorText(new TypeError('Headers.append: "Bearer sk-ant-api03-abcDEF_123 \nCLAUDE_MODEL=x" is an invalid header value.'));
    expect(t).not.toContain("abcDEF");
    expect(t).toContain("TypeError");
  });
});
