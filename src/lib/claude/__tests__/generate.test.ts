import { describe, expect, it, vi } from "vitest";
import forecastJson from "../../weather/__fixtures__/forecast.json";
import { aggregateForecast } from "../../weather/aggregate";
import { CITIES } from "../../weather/cities";
import { allowedNumbers } from "../../weather/facts";
import { parseForecast } from "../../weather/fetchForecast";
import { checkNumbers } from "../../text/numberCheck";
import { dayWords, draftToText } from "../../text/ruleDraft";
import { generateWithClaude } from "../generate";
import { buildUserMessage, factsPayload, SYSTEM_PROMPT } from "../prompt";
import { fakeClient } from "./fakeClient";

const day = aggregateForecast(parseForecast(forecastJson)).days[1]; // 12.12., vollständig
const words = dayWords(day.date, 1);

function validJson(over: Record<string, unknown> = {}) {
  return JSON.stringify({
    headline: "Morgen Schnee in drei Landeshauptstädten – Höchstwerte 3 bis 7 Grad",
    lead: "Morgen bleibt es kühl. Die meiste Sonne bekommt Klagenfurt mit 8 Stunden.",
    paragraphs: CITIES.map((c) => ({ bundesland: c.state, text: `In ${c.name} wird es ruhig.` })),
    push: "Morgen Schnee in drei Landeshauptstädten – Höchstwerte 3 bis 7 Grad.",
    social: "Morgen Schnee in drei Landeshauptstädten. #Wetter",
    ...over,
  });
}

describe("generateWithClaude", () => {
  it("liefert einen gültigen Entwurf und streamt den Text", async () => {
    const { client } = fakeClient([{ text: validJson() }]);
    const deltas: string[] = [];
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words, onText: (t) => deltas.push(t) });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.attempts).toBe(1);
    expect(out.draft.paragraphs.map((p) => p.city)).toEqual(CITIES.map((c) => c.name));
    expect(deltas.join("")).toBe(validJson());
    // Zahlen-Abgleich auf dem Claude-Text
    for (const f of ["article", "push", "social"] as const) {
      expect(checkNumbers(draftToText(out.draft, f), allowedNumbers(day)).ok).toBe(true);
    }
  });

  it("schickt die Anfrage so, wie Sonnet 5.5 sie annimmt", async () => {
    const { client, calls } = fakeClient([{ text: validJson() }]);
    await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    const p = calls[0];
    expect(p.model).toBe("claude-sonnet-5-5");
    expect(p.output_config).toMatchObject({ effort: "medium", format: { type: "json_schema" } });
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    // keine Parameter, die das Modell mit 400 ablehnt
    for (const k of ["temperature", "top_p", "top_k", "tool_choice", "thinking"]) expect(p).not.toHaveProperty(k);
    const msgs = p.messages as { role: string }[];
    expect(msgs).toHaveLength(1);
    expect(msgs[0].role).toBe("user"); // kein Assistant-Prefill
    expect(p.system).toBe(SYSTEM_PROMPT);
  });

  it("lässt den Fallback bei Modellen ohne Unterstützung weg", async () => {
    const { client, calls } = fakeClient([{ text: validJson() }]);
    await generateWithClaude({ client, model: "claude-haiku-5-5", day, words });
    expect(calls[0]).not.toHaveProperty("fallbacks");
    expect(calls[0]).not.toHaveProperty("betas");
  });

  it("ungültig → genau ein Retry mit Fehlerbeschreibung → gültig", async () => {
    const { client, calls } = fakeClient([{ text: '{"headline": "kaputt' }, { text: validJson() }]);
    const onRetry = vi.fn();
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words, onRetry });
    expect(out).toMatchObject({ ok: true, attempts: 2 });
    expect(onRetry).toHaveBeenCalledOnce();
    const second = (calls[1].messages as { content: string }[])[0].content;
    expect(second).toContain("kein gültiges JSON");
  });

  it("Schema-Verletzung (Push zu lang, Absatz fehlt) zählt als ungültig", async () => {
    const { client, calls } = fakeClient([
      { text: validJson({ push: "x".repeat(111), paragraphs: [] }) },
      { text: validJson() },
    ]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out).toMatchObject({ ok: true, attempts: 2 });
    const hint = (calls[1].messages as { content: string }[])[0].content;
    expect(hint).toMatch(/Push länger als 110|9 Absätze/);
  });

  it("2× ungültig → ok: false (Aufrufer zeigt Regel-Entwurf)", async () => {
    const { client, calls } = fakeClient([{ text: "nö" }, { text: validJson({ headline: "Ohne Zahl" }) }]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out).toMatchObject({ ok: false, reason: "invalid", attempts: 2 });
    expect(calls).toHaveLength(2);
  });

  it("Refusal → kein Retry, ok: false", async () => {
    const { client, calls } = fakeClient([{ text: "", stop_reason: "refusal" }]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out).toMatchObject({ ok: false, reason: "refusal", attempts: 1 });
    expect(calls).toHaveLength(1);
  });

  it("max_tokens → Retry", async () => {
    const { client } = fakeClient([{ text: validJson().slice(0, 50), stop_reason: "max_tokens" }, { text: validJson() }]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out).toMatchObject({ ok: true, attempts: 2 });
  });

  it("meldet, wenn ein Ersatzmodell übernommen hat", async () => {
    const { client } = fakeClient([{ text: validJson(), model: "claude-sonnet-5", iterations: [{ type: "fallback_message" }] }]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out).toMatchObject({ ok: true, usedFallbackModel: true, model: "claude-sonnet-5" });
  });

  it("Zahlen-Abgleich markiert erfundene Zahlen im Claude-Text", async () => {
    const { client } = fakeClient([{ text: validJson({ lead: "Morgen bis zu 14 Grad in Graz." }) }]);
    const out = await generateWithClaude({ client, model: "claude-sonnet-5-5", day, words });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const r = checkNumbers(draftToText(out.draft, "article"), allowedNumbers(day));
    expect(r.mismatches.map((m) => m.raw)).toEqual(["14"]);
  });
});

describe("Prompt", () => {
  it("enthält alle Textregeln", () => {
    for (const s of ["du", "Dezimalkomma", "Jänner", "75 km/h", "1 mm", "Glätte", "über Grund", "Erfinde nichts", "110", "200", "Teil-Tag", "„Mild“ erst ab 10 Grad", "„frühlingshaft“ erst ab 15 Grad", "zwei Landeshauptstädte", "0 Sonnenstunden", "nicht was ausbleibt", "keine Uhrzeiten", "Prüf vor der Antwort"]) {
      expect(SYSTEM_PROMPT).toContain(s);
    }
  });
  it("liefert nur gerundete Fakten und die berechneten Wortregeln", () => {
    const p = factsPayload(day, words);
    expect(p.landeshauptstaedte).toHaveLength(9);
    for (const c of p.landeshauptstaedte) {
      for (const v of [c.tiefstwertC, c.hoechstwertC, c.sonnenstunden]) expect(v === null || Number.isInteger(v)).toBe(true);
      expect(c.staerksteBoeKmh === null || c.staerksteBoeKmh % 5 === 0).toBe(true);
    }
    const msg = buildUserMessage(day, words);
    expect(msg).toContain('"bezeichnung": "morgen"');
    expect(msg).not.toContain("früherer Entwurf");
  });
});
