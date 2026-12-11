/**
 * Liest aus einem noch unvollständigen JSON-Text (Claude streamt die Antwort Zeichen
 * für Zeichen) die schon geschriebenen Textfelder heraus – für die Live-Vorschau.
 */

function readString(src: string, from: number): string {
  let out = "";
  for (let i = from; i < src.length; i++) {
    const ch = src[i];
    if (ch === '"') return out;
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = src[i + 1];
    if (next === undefined) return out;
    i++;
    if (next === "n") out += "\n";
    else if (next === "t") out += "\t";
    else if (next === "u") {
      const hex = src.slice(i + 1, i + 5);
      if (hex.length < 4) return out;
      out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else out += next;
  }
  return out;
}

function field(src: string, key: string): string | null {
  const m = new RegExp(`"${key}"\\s*:\\s*"`).exec(src);
  return m ? readString(src, m.index + m[0].length) : null;
}

export interface PartialDraft {
  headline: string | null;
  lead: string | null;
  paragraphs: { bundesland: string | null; text: string }[];
  push: string | null;
  social: string | null;
}

export function parsePartialDraft(src: string): PartialDraft {
  const paragraphs: PartialDraft["paragraphs"] = [];
  const re = /"bundesland"\s*:\s*"([^"]*)"\s*,\s*"text"\s*:\s*"/g;
  for (const m of src.matchAll(re)) {
    paragraphs.push({ bundesland: m[1], text: readString(src, (m.index ?? 0) + m[0].length) });
  }
  return {
    headline: field(src, "headline"),
    lead: field(src, "lead"),
    paragraphs,
    push: field(src, "push"),
    social: field(src, "social"),
  };
}

/** Vorschau-Text in Artikel-Form. */
export function previewText(p: PartialDraft): string {
  const parts: string[] = [];
  if (p.headline) parts.push(p.headline);
  if (p.lead) parts.push(p.lead);
  for (const para of p.paragraphs) parts.push(`${para.bundesland ?? ""}\n${para.text}`.trim());
  if (p.push) parts.push(`Push: ${p.push}`);
  if (p.social) parts.push(`Social: ${p.social}`);
  return parts.join("\n\n");
}
