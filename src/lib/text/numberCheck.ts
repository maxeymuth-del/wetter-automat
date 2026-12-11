/**
 * Zahlen-Abgleich: findet alle Zahlen in einem Text und prüft, ob sie in der
 * Faktentabelle vorkommen. Versteht Dezimalkomma („0,3“), Tausenderpunkt („1.400“),
 * Minus („-3“, „−3“, „minus 3“) und Bereiche („2 bis 5“, „2–5“, „2-5“).
 */

export interface NumberToken {
  /** Position im Text (inklusive Vorzeichen) */
  start: number;
  end: number;
  raw: string;
  value: number;
}

export interface CheckedToken extends NumberToken {
  ok: boolean;
}

export interface NumberCheckResult {
  tokens: CheckedToken[];
  mismatches: CheckedToken[];
  ok: boolean;
}

// Vor der Zahl darf weder Buchstabe noch Ziffer stehen (z. B. „B17“, „A1“).
const NUMBER_RE =
  /(?<![\p{L}\d,.])(?:(minus\s+)|([-−])(?=\d))?(\d{1,3}(?:\.\d{3})+(?!\d)|\d+)(?:,(\d+))?/giu;

/** Ausgeschriebene Zahlen, die als Anzahl vorkommen („drei Landeshauptstädte“). */
export const NUMBER_WORDS: Record<string, number> = {
  zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9,
  zehn: 10, elf: 11, zwölf: 12,
};
const WORD_RE = new RegExp(`(?<!\\p{L})(${Object.keys(NUMBER_WORDS).join("|")})(?!\\p{L})`, "giu");

export function extractNumbers(text: string): NumberToken[] {
  const out: NumberToken[] = [];
  for (const m of text.matchAll(WORD_RE)) {
    const start = m.index ?? 0;
    out.push({ start, end: start + m[0].length, raw: m[0], value: NUMBER_WORDS[m[0].toLowerCase()] });
  }
  for (const m of text.matchAll(NUMBER_RE)) {
    const [raw, minusWord, minusSign, intPart, frac] = m;
    const start = m.index ?? 0;
    // „minus“ muss ein eigenes Wort sein (nicht „Kilominus“ o. Ä.) – \p{L}-Lookbehind
    // greift bereits am Wortanfang.
    const negative = Boolean(minusWord || minusSign);
    const abs = Number(intPart.replace(/\./g, "") + (frac ? `.${frac}` : ""));
    out.push({ start, end: start + raw.length, raw, value: negative && abs !== 0 ? -abs : abs });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function checkNumbers(text: string, allowed: readonly number[]): NumberCheckResult {
  const tokens = extractNumbers(text).map((t) => ({
    ...t,
    ok: allowed.some((a) => Math.abs(a - t.value) < 1e-9),
  }));
  const mismatches = tokens.filter((t) => !t.ok);
  return { tokens, mismatches, ok: mismatches.length === 0 };
}

/** Zerlegt den Text in Abschnitte für die Anzeige (Zahl ok / Zahl falsch / Text). */
export function segmentText(
  text: string,
  tokens: readonly CheckedToken[],
): { text: string; kind: "text" | "ok" | "bad" }[] {
  const segs: { text: string; kind: "text" | "ok" | "bad" }[] = [];
  let pos = 0;
  for (const t of tokens) {
    if (t.start > pos) segs.push({ text: text.slice(pos, t.start), kind: "text" });
    segs.push({ text: text.slice(t.start, t.end), kind: t.ok ? "ok" : "bad" });
    pos = t.end;
  }
  if (pos < text.length) segs.push({ text: text.slice(pos), kind: "text" });
  return segs;
}
