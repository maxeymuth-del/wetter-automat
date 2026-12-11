"use client";

import { useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { checkNumbers, segmentText } from "@/lib/text/numberCheck";
import { parsePartialDraft, previewText } from "@/lib/text/partialPreview";
import { wordRuleWarnings } from "@/lib/text/wordRules";
import {
  PUSH_MAX,
  SOCIAL_MAX,
  dayWords,
  draftToText,
  generateRuleDraft,
  weekdayOf,
  type Draft,
  type DraftFormat,
} from "@/lib/text/ruleDraft";
import { partialLabel, viennaParts, type DayFacts } from "@/lib/weather/aggregate";
import { allowedNumbers } from "@/lib/weather/facts";
import { FactsTable } from "./FactsTable";

const FORMATS: { id: DraftFormat; label: string; max: number | null }[] = [
  { id: "article", label: "Online-Artikel", max: null },
  { id: "push", label: "Push", max: PUSH_MAX },
  { id: "social", label: "Social", max: SOCIAL_MAX },
];

const RELATIVE = ["Heute", "Morgen", "Übermorgen"];

/** Woher der Entwurf eines Tages stammt – wird über dem Editor angezeigt. */
interface Origin {
  source: "claude" | "rule";
  model?: string;
  notice?: string;
}

/** Ereignisse der API-Route (NDJSON). */
type DraftEvent =
  | { type: "start"; model: string }
  | { type: "delta"; text: string }
  | { type: "retry"; reason: string }
  | { type: "done"; source: "claude" | "rule"; draft: Draft; model?: string; notice?: string };

// „Heute“ in Wien – erst im Browser bekannt (auf dem Server: null).
const noopSubscribe = () => () => {};
function useViennaToday(): string | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => viennaParts(Date.now()).date,
    () => null,
  );
}

function daysBetween(a: string, b: string): number {
  const toUtc = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

function shortDate(date: string): string {
  const [, m, d] = date.split("-");
  return `${weekdayOf(date).slice(0, 2)}, ${Number(d)}.${Number(m)}.`;
}

/** Segmentierte Auswahl als Radio-Gruppe: per Tastatur mit Pfeiltasten bedienbar. */
function Segmented<T extends string>({
  legend,
  name,
  options,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  options: { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="cursor-pointer rounded-md border border-zinc-400 px-3 py-1.5 text-sm has-checked:border-zinc-900 has-checked:bg-zinc-900 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-blue-600 has-focus-visible:ring-offset-2 dark:border-zinc-600 dark:has-checked:border-zinc-100 dark:has-checked:bg-zinc-100 dark:has-checked:text-zinc-900"
          >
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            <span className="font-medium">{o.label}</span>
            {o.hint && <span className="ml-1 opacity-80">· {o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const btn =
  "rounded-md px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50";

export function WeatherDesk({ days, dataStand }: { days: DayFacts[]; dataStand: string }) {
  const today = useViennaToday();
  const ids = useId();

  // Tage relativ zu „heute“ in Wien; ohne Uhrzeit (Server) gilt der erste Prognosetag als heute.
  const options = useMemo(() => {
    const withOffset = days.map((d, i) => ({ day: d, offset: today ? daysBetween(today, d.date) : i }));
    const visible = withOffset.filter((o) => o.offset >= 0 && o.offset <= 2);
    return visible.length ? visible : withOffset.slice(0, 3);
  }, [days, today]);

  const [selected, setSelected] = useState<string>(days[1]?.date ?? days[0].date);
  const [format, setFormat] = useState<DraftFormat>("article");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState("");
  const [origins, setOrigins] = useState<Record<string, Origin>>({});
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState("");
  const [error, setError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const current = options.find((o) => o.day.date === selected) ?? options[0];
  const day = current.day;
  const key = `${day.date}|${format}`;
  const text = drafts[key] ?? "";
  const max = FORMATS.find((f) => f.id === format)!.max;
  const allowed = useMemo(() => allowedNumbers(day), [day]);
  const check = useMemo(() => checkNumbers(text, allowed), [text, allowed]);
  const warnings = useMemo(() => (text ? wordRuleWarnings(text, day) : []), [text, day]);
  const origin = origins[day.date];

  /** Legt einen Entwurf für alle drei Formate des Tages ab. */
  function store(date: string, draft: Draft, o: Origin) {
    setDrafts((d) => {
      const next = { ...d };
      for (const f of FORMATS) next[`${date}|${f.id}`] = draftToText(draft, f.id);
      return next;
    });
    setOrigins((x) => ({ ...x, [date]: o }));
  }

  function ruleDraft() {
    const draft = generateRuleDraft(day, dayWords(day.date, today ? current.offset : null));
    store(day.date, draft, { source: "rule" });
    setError("");
    setStatus("Regel-Entwurf erstellt (Artikel, Push und Social).");
  }

  async function claudeDraft() {
    const date = day.date;
    setBusy(true);
    setError("");
    setLive("");
    setStatus("Claude schreibt den Entwurf …");
    let raw = "";
    try {
      const res = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? `Der Server antwortet mit Fehler ${res.status}.`);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let done: Extract<DraftEvent, { type: "done" }> | null = null;
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as DraftEvent;
          if (ev.type === "delta") {
            raw += ev.text;
            setLive(previewText(parsePartialDraft(raw)));
          } else if (ev.type === "retry") {
            raw = "";
            setLive("");
            setStatus("Die erste Antwort war ungültig – Claude versucht es noch einmal …");
          } else if (ev.type === "done") {
            done = ev;
          }
        }
      }
      if (!done) throw new Error("Die Verbindung wurde unterbrochen, bevor der Entwurf fertig war.");
      store(date, done.draft, { source: done.source, model: done.model, notice: done.notice });
      setStatus(
        done.source === "claude"
          ? "Claude-Entwurf fertig (Artikel, Push und Social). Bitte prüfen."
          : done.notice ?? "Regel-Entwurf angezeigt.",
      );
    } catch (e) {
      const msg =
        e instanceof TypeError
          ? "Der Server ist nicht erreichbar. Bitte Verbindung prüfen oder den Regel-Entwurf nutzen."
          : e instanceof Error
            ? e.message
            : "Unbekannter Fehler.";
      setError(msg);
      setStatus("");
    } finally {
      setBusy(false);
      setLive("");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Text in die Zwischenablage kopiert.");
    } catch {
      // Fallback für Browser ohne Clipboard-API-Freigabe
      textareaRef.current?.select();
      const ok = document.execCommand?.("copy");
      setStatus(
        ok
          ? "Text in die Zwischenablage kopiert."
          : "Kopieren nicht möglich – der Text ist markiert, bitte mit Strg/Cmd+C kopieren.",
      );
    }
  }

  const over = max !== null && text.length > max;

  return (
    <>
      <div className="sticky top-0 z-10 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1">
          <strong>Entwurf – vor Veröffentlichung prüfen</strong>
          <span>Datenstand: Modelllauf {dataStand} (Wiener Zeit)</span>
          <span>Quelle: GeoSphere Austria</span>
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Wetter-Automat</h1>
        <p className="mt-1 text-zinc-700 dark:text-zinc-300">
          Wettermeldung für alle neun Bundesländer aus der Prognose von GeoSphere Austria. Du prüfst,
          bearbeitest und kopierst – veröffentlicht wird nichts automatisch.
        </p>

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:gap-8">
          <Segmented
            legend="Tag"
            name="tag"
            value={day.date}
            onChange={setSelected}
            options={options.map((o) => ({
              value: o.day.date,
              label: today ? `${RELATIVE[o.offset] ?? ""} ${shortDate(o.day.date)}`.trim() : shortDate(o.day.date),
              hint: o.day.partial ? partialLabel(o.day).replace("Werte ", "") : undefined,
            }))}
          />
          <Segmented
            legend="Format"
            name="format"
            value={format}
            onChange={setFormat}
            options={FORMATS.map((f) => ({
              value: f.id,
              label: f.label,
              hint: f.max ? `max. ${f.max}` : undefined,
            }))}
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <section aria-labelledby={`${ids}-editor`}>
            <h2 id={`${ids}-editor`} className="text-lg font-semibold">Entwurf</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={ruleDraft} disabled={busy} className={`${btn} bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300`}>
                Regel-Entwurf
              </button>
              <button
                type="button"
                onClick={claudeDraft}
                disabled={busy}
                aria-describedby={`${ids}-claude-hint`}
                className={`${btn} border border-zinc-900 hover:bg-zinc-100 dark:border-zinc-100 dark:hover:bg-zinc-800`}
              >
                {busy ? "Claude schreibt …" : "Mit Claude schreiben"}
              </button>
              <button
                type="button"
                onClick={copy}
                disabled={!text || busy}
                className={`${btn} border border-zinc-400 hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800`}
              >
                Kopieren
              </button>
            </div>
            <p id={`${ids}-claude-hint`} className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              Beide Knöpfe füllen Artikel, Push und Social für den gewählten Tag. Claude bekommt nur
              die Fakten aus der Tabelle; jede Zahl wird danach geprüft.
            </p>
            {error && (
              <p role="alert" className="mt-3 rounded-md border border-red-700 bg-red-50 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-100">
                {error}
              </p>
            )}
            {origin && !busy && (
              <p className="mt-3 rounded-md bg-zinc-100 px-3 py-2 text-sm dark:bg-zinc-800">
                <span className="font-semibold">
                  {origin.source === "claude" ? `Entwurf von Claude (${origin.model ?? "Modell unbekannt"})` : "Regel-Entwurf (ohne KI)"}
                </span>
                {origin.notice && <span className="block text-amber-900 dark:text-amber-200">{origin.notice}</span>}
              </p>
            )}

            <label htmlFor={`${ids}-text`} className="mt-4 block text-sm font-semibold">
              Text ({FORMATS.find((f) => f.id === format)!.label}, bearbeitbar)
            </label>
            {busy && (
              <div
                aria-busy="true"
                className="mt-1 max-h-[28rem] min-h-40 overflow-y-auto rounded-md border border-dashed border-zinc-400 bg-zinc-50 p-3 text-sm leading-relaxed whitespace-pre-wrap text-zinc-700 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-300"
              >
                {live || "Claude denkt nach …"}
                <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-zinc-500 align-middle" aria-hidden="true" />
              </div>
            )}
            <textarea
              hidden={busy}
              id={`${ids}-text`}
              ref={textareaRef}
              value={text}
              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
              placeholder="Noch kein Entwurf. Klick auf „Regel-Entwurf“."
              rows={format === "article" ? 18 : 5}
              aria-describedby={`${ids}-count`}
              className="mt-1 w-full rounded-md border border-zinc-400 bg-white p-3 font-mono text-sm leading-relaxed focus-visible:outline-2 focus-visible:outline-blue-600 dark:border-zinc-600 dark:bg-zinc-900"
            />
            <p
              id={`${ids}-count`}
              className={`mt-1 text-sm tabular-nums ${over ? "font-semibold text-red-700 dark:text-red-400" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              {text.length} {max !== null ? `/ ${max}` : ""} Zeichen
              {over && ` – ${text.length - max!} Zeichen zu lang`}
            </p>
            <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm">
              {status}
            </p>
          </section>

          <section aria-labelledby={`${ids}-check`}>
            <h2 id={`${ids}-check`} className="text-lg font-semibold">Zahlen-Check</h2>
            <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
              Jede Zahl im Text muss in der Faktentabelle unten stehen. Abweichungen sind rot markiert.
            </p>
            {text ? (
              <>
                <p
                  className={`mt-3 rounded-md px-3 py-2 text-sm font-semibold ${
                    check.ok
                      ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                      : "bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100"
                  }`}
                >
                  {check.ok
                    ? `✓ Alle ${check.tokens.length} Zahlen stehen in der Faktentabelle.`
                    : `✗ ${check.mismatches.length} ${check.mismatches.length === 1 ? "Zahl steht" : "Zahlen stehen"} nicht in der Faktentabelle: ${check.mismatches.map((m) => m.raw).join(", ")}`}
                </p>
                {warnings.length > 0 && (
                  <ul className="mt-2 list-disc rounded-md bg-amber-50 py-2 pr-3 pl-7 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-50">
                    {warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-3 rounded-md border border-zinc-300 p-3 text-sm leading-relaxed whitespace-pre-wrap dark:border-zinc-700">
                  {segmentText(text, check.tokens).map((s, i) =>
                    s.kind === "bad" ? (
                      <mark key={i} className="rounded bg-red-200 px-0.5 font-semibold text-red-900 underline decoration-wavy dark:bg-red-900 dark:text-red-50">
                        {s.text}
                        <span className="sr-only"> (nicht in der Faktentabelle)</span>
                      </mark>
                    ) : (
                      <span key={i}>{s.text}</span>
                    ),
                  )}
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400">Noch kein Text zum Prüfen.</p>
            )}
          </section>
        </div>

        <section className="mt-8" aria-label="Faktentabelle">
          <FactsTable day={day} />
        </section>
      </main>
    </>
  );
}
