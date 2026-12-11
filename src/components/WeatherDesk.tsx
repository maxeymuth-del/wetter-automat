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
import { AustriaMap } from "./AustriaMap";
import { FactsTable } from "./FactsTable";
import { ThemeToggle } from "./ThemeToggle";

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
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-md border border-line-strong bg-surface px-3 text-sm hover:bg-surface-2 has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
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
            {o.hint && <span className="ml-1 opacity-85">· {o.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const btn =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50";

/** Ab so vielen Stunden seit dem Modelllauf gelten die Daten als veraltet (Läufe kommen alle 3 h). */
const STALE_HOURS = 6;

/** Ganze Stunden seit dem Modelllauf – erst im Browser bekannt (auf dem Server: null). */
function useHoursSince(iso: string): number | null {
  return useSyncExternalStore(
    noopSubscribe,
    () => Math.floor((Date.now() - Date.parse(iso)) / 3_600_000),
    () => null,
  );
}

export function WeatherDesk({
  days,
  dataStand,
  referenceTime,
  stale = false,
}: {
  days: DayFacts[];
  dataStand: string;
  referenceTime: string;
  /** GeoSphere war beim letzten Abruf nicht erreichbar – gezeigt werden gespeicherte Daten */
  stale?: boolean;
}) {
  const age = useHoursSince(referenceTime);
  const outdated = stale || (age !== null && age >= STALE_HOURS);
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
      <aside aria-label="Hinweis und Datenstand" className="sticky top-0 z-20 border-b border-warn-line bg-warn-bg text-xs text-warn-ink sm:text-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-1.5 sm:px-6 sm:py-2">
          <strong className="inline-flex items-center gap-1.5">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3 2 20h20L12 3zM12 10v4M12 17h.01" />
            </svg>
            Entwurf – vor Veröffentlichung prüfen
          </strong>
          <span>Datenstand: Modelllauf {dataStand} (Wiener Zeit)</span>
          <span>Quelle: GeoSphere Austria</span>
          {outdated && (
            <span role="status" className="w-full font-semibold">
              {stale
                ? "GeoSphere Austria ist gerade nicht erreichbar – angezeigt werden die zuletzt geladenen Daten."
                : `Achtung: Die Daten sind ${age} Stunden alt – neue Modellläufe kommen nicht an.`}
            </span>
          )}
        </div>
      </aside>

      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-start justify-between gap-3 px-4 py-4 sm:items-center sm:px-6">
          <div className="min-w-0">
            <h1 className="font-serif text-2xl font-bold tracking-tight sm:text-3xl">Wetter-Automat</h1>
            <p className="mt-0.5 max-w-2xl text-sm text-muted">
              Wettermeldung für alle neun Bundesländer aus der Prognose von GeoSphere Austria. Du prüfst,
              bearbeitest und kopierst – veröffentlicht wird nichts automatisch.
            </p>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:gap-x-8">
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

        {/* Handy: Entwurf, Zahlen-Check, Karte. Desktop: Karte + Zahlen-Check links, Entwurf rechts. */}
        <div className="mt-5 grid grid-cols-1 gap-5 [grid-template-areas:'editor'_'check'_'map'] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:[grid-template-areas:'map_editor'_'check_editor']">
          <section aria-label="Karte" className="[grid-area:map]">
            <AustriaMap day={day} dayLabel={today && RELATIVE[current.offset] ? `${RELATIVE[current.offset].toLowerCase()}, ${shortDate(day.date)}` : shortDate(day.date)} />
          </section>

          <section id="entwurf" tabIndex={-1} aria-labelledby={`${ids}-editor`} className="rounded-lg border border-line bg-surface p-4 [grid-area:editor] sm:p-5">
            <h2 id={`${ids}-editor`} className="text-lg font-semibold">Entwurf</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={claudeDraft}
                disabled={busy}
                aria-describedby={`${ids}-claude-hint`}
                className={`${btn} bg-accent text-on-accent hover:bg-accent-hover`}
              >
                {busy ? (
                  <>
                    <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Claude schreibt …
                  </>
                ) : (
                  "Mit Claude schreiben"
                )}
              </button>
              <button type="button" onClick={ruleDraft} disabled={busy} className={`${btn} border border-accent text-accent hover:bg-accent-soft`}>
                Regel-Entwurf
              </button>
              <button
                type="button"
                onClick={copy}
                disabled={!text || busy}
                className={`${btn} border border-line-strong hover:bg-surface-2`}
              >
                Kopieren
              </button>
            </div>
            <p id={`${ids}-claude-hint`} className="mt-2 text-xs text-muted">
              Beide Knöpfe füllen Artikel, Push und Social für den gewählten Tag. Claude bekommt nur
              die Fakten aus der Tabelle; jede Zahl wird danach geprüft.
            </p>
            {error && (
              <p role="alert" className="mt-3 rounded-md border border-bad bg-bad-bg px-3 py-2 text-sm text-ink">
                <strong className="text-bad">Fehler: </strong>
                {error}
              </p>
            )}
            {origin && !busy && (
              <p className="mt-3 rounded-md bg-surface-2 px-3 py-2 text-sm">
                <span className="font-semibold">
                  {origin.source === "claude" ? `Entwurf von Claude (${origin.model ?? "Modell unbekannt"})` : "Regel-Entwurf (ohne KI)"}
                </span>
                {origin.notice && <span className="mt-1 block rounded bg-warn-bg px-2 py-1 text-warn-ink">{origin.notice}</span>}
              </p>
            )}

            <label htmlFor={`${ids}-text`} className="mt-4 block text-sm font-semibold">
              Text ({FORMATS.find((f) => f.id === format)!.label}, bearbeitbar)
            </label>
            {busy && (
              <div
                aria-busy="true"
                aria-label="Claude schreibt – Vorschau"
                className="mt-1 max-h-[32rem] min-h-40 overflow-y-auto rounded-md border border-dashed border-line-strong bg-surface-2 p-3 text-sm leading-relaxed whitespace-pre-wrap"
              >
                {live || "Claude denkt nach …"}
                <span className="ml-0.5 inline-block h-4 w-2 animate-pulse bg-muted align-middle" aria-hidden="true" />
              </div>
            )}
            <textarea
              hidden={busy}
              id={`${ids}-text`}
              ref={textareaRef}
              value={text}
              onChange={(e) => setDrafts((d) => ({ ...d, [key]: e.target.value }))}
              placeholder="Noch kein Entwurf. Klick auf „Mit Claude schreiben“ oder „Regel-Entwurf“."
              rows={format === "article" ? 20 : 5}
              aria-describedby={`${ids}-count`}
              className="mt-1 w-full rounded-md border border-line-strong bg-bg p-3 font-sans text-[0.95rem] leading-relaxed placeholder:text-muted"
            />
            <p
              id={`${ids}-count`}
              className={`mt-1 text-sm tabular-nums ${over ? "font-semibold text-bad" : "text-muted"}`}
            >
              {text.length} {max !== null ? `/ ${max}` : ""} Zeichen
              {over && ` – ${text.length - max!} Zeichen zu lang`}
            </p>
            <p role="status" aria-live="polite" className="mt-1 min-h-5 text-sm">
              {status}
            </p>
          </section>

          <section aria-labelledby={`${ids}-check`} className="rounded-lg border border-line bg-surface p-4 [grid-area:check] sm:p-5">
            <h2 id={`${ids}-check`} className="text-lg font-semibold">Zahlen-Check</h2>
            <p className="mt-1 text-sm text-muted">
              Jede Zahl im Text muss in der Faktentabelle stehen. Abweichungen sind rot, unterstrichen
              und mit ✗ markiert.
            </p>
            {text ? (
              <>
                <p
                  className={`mt-3 rounded-md px-3 py-2 text-sm font-semibold ${check.ok ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad"}`}
                >
                  {check.ok
                    ? `✓ Alle ${check.tokens.length} Zahlen stehen in der Faktentabelle.`
                    : `✗ ${check.mismatches.length} ${check.mismatches.length === 1 ? "Zahl steht" : "Zahlen stehen"} nicht in der Faktentabelle: ${check.mismatches.map((m) => m.raw).join(", ")}`}
                </p>
                {warnings.length > 0 && (
                  <ul className="mt-2 list-disc rounded-md border border-warn-line bg-warn-bg py-2 pr-3 pl-7 text-sm text-warn-ink">
                    {warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                )}
                <div tabIndex={0} role="region" aria-label="Geprüfter Text mit Markierungen" className="mt-3 max-h-[28rem] overflow-y-auto rounded-md border border-line p-3 text-sm leading-relaxed whitespace-pre-wrap">
                  {segmentText(text, check.tokens).map((s, i) =>
                    s.kind === "bad" ? (
                      <mark
                        key={i}
                        title="Nicht in der Faktentabelle"
                        className="rounded bg-bad-bg px-0.5 font-semibold text-bad underline decoration-wavy decoration-2 underline-offset-2"
                      >
                        <span aria-hidden="true">✗&#8239;</span>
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
              <p className="mt-3 text-sm text-muted">Noch kein Text zum Prüfen.</p>
            )}
          </section>
        </div>

        <section className="mt-6" aria-label="Faktentabelle">
          <FactsTable day={day} />
        </section>
      </main>
    </>
  );
}
