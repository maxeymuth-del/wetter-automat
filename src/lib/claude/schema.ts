import { z } from "zod";
import { CITIES } from "../weather/cities";
import { extractNumbers } from "../text/numberCheck";
import { PUSH_MAX, SOCIAL_MAX, type Draft } from "../text/ruleDraft";

export const STATES = CITIES.map((c) => c.state);

/**
 * JSON-Schema für die strukturierte Ausgabe (output_config.format). Längen und Anzahl
 * der Absätze kann das API-Schema nicht ausdrücken – die prüft zod danach.
 */
export const DRAFT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["headline", "lead", "paragraphs", "push", "social"],
  properties: {
    headline: { type: "string", description: "Schlagzeile mit mindestens einer Zahl" },
    lead: { type: "string", description: "Lead, 2–4 kurze Sätze" },
    paragraphs: {
      type: "array",
      description: "Genau ein Absatz pro Bundesland, alle neun",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["bundesland", "text"],
        properties: {
          bundesland: { type: "string", enum: STATES },
          text: { type: "string" },
        },
      },
    },
    push: { type: "string", description: `Push-Nachricht, höchstens ${PUSH_MAX} Zeichen` },
    social: { type: "string", description: `Social-Post, höchstens ${SOCIAL_MAX} Zeichen` },
  },
} as const;

const nonEmpty = z.string().trim().min(1, "darf nicht leer sein");

export const claudeDraftSchema = z
  .object({
    headline: nonEmpty.refine((h) => extractNumbers(h).length > 0, "Schlagzeile braucht eine Zahl"),
    lead: nonEmpty,
    paragraphs: z
      .array(z.object({ bundesland: z.enum(STATES as [string, ...string[]]), text: nonEmpty }))
      .length(STATES.length, `genau ${STATES.length} Absätze nötig`),
    push: nonEmpty.max(PUSH_MAX, `Push länger als ${PUSH_MAX} Zeichen`),
    social: nonEmpty.max(SOCIAL_MAX, `Social länger als ${SOCIAL_MAX} Zeichen`),
  })
  .refine((d) => new Set(d.paragraphs.map((p) => p.bundesland)).size === STATES.length, {
    message: "jedes Bundesland genau einmal",
    path: ["paragraphs"],
  });

export type ClaudeDraft = z.infer<typeof claudeDraftSchema>;

/** Kurze, für den Retry-Prompt lesbare Fehlerbeschreibung. */
export function describeIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "Antwort"}: ${i.message}`)
    .join("; ");
}

/** Bringt die Claude-Antwort in die Form des Regel-Entwurfs (Absätze in Karten-Reihenfolge). */
export function toDraft(d: ClaudeDraft): Draft {
  return {
    headline: d.headline.trim(),
    lead: d.lead.trim(),
    paragraphs: CITIES.map((c) => ({
      state: c.state,
      city: c.name,
      text: d.paragraphs.find((p) => p.bundesland === c.state)!.text.trim(),
    })),
    push: d.push.trim(),
    social: d.social.trim(),
  };
}
