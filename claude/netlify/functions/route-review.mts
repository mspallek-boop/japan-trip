/**
 * Prüft die **ganze Route** und schlägt vor, Tage anders zu verteilen.
 *
 * Abgrenzung zu den anderen beiden KI-Routen:
 *   /api/enrich    schätzt Angaben zu einzelnen Orten.
 *   /api/optimize  bewertet die Reihenfolge innerhalb eines Tages.
 *   diese hier     fragt, ob der Kalender als Ganzes stimmt.
 *
 * Warum das eine eigene Route ist: `balance.ts` in der App rechnet laufend und
 * kostenlos nach, welcher Tausch rechnerisch mehr Ziele unterbringt. Was eine
 * Rechnung nicht weiß, ist der Rest — dass Nara abends leer wird und man den
 * Tag dort nicht braucht, dass sich zwei Fahrtage hintereinander anders anfühlen
 * als auf dem Papier, dass ein Ort besser früh im Urlaub liegt. Genau danach
 * wird hier gefragt.
 *
 * Die Antwort ist ein Vorschlag, kein Befehl: Streich- und Zusatztage werden
 * gegen die vom Client übergebenen Listen geprüft, alles andere fällt weg.
 * Angewendet wird nichts serverseitig.
 *
 * Ohne AI_API_KEY antwortet die Route ehrlich mit "nicht eingerichtet".
 */

import { sanitizeRouteTips, type RouteTip } from "../../src/lib/routeTips";

export type { RouteTip };

interface DaySummary {
  nr: number;
  blockId: number;
  date: string;
  title: string;
  region: string;
  overnight: string | null;
  /** Minuten, die für Ziele übrig sind */
  availableMin: number;
  /** Minuten, die alle Ziele des Tages zusammen bräuchten */
  neededMin: number;
  fitCount: number;
  totalCount: number;
  /** größter Abstand zweier Ziele des Tages in km */
  spreadKm: number;
  /** fußläufige Gruppen: "Higashiyama (14 Ziele, 2,1 km)" */
  blobs: string[];
  /** ist der ganze Tag ein einziger Spaziergang? */
  oneBlobDay: boolean;
}

interface RouteInput {
  variant: string;
  days: DaySummary[];
  /** Bausteine, die gestrichen werden dürfen */
  droppable: Array<{ blockId: number; label: string; consequence: string }>;
  /** Zusatztage, die eingesetzt werden dürfen */
  extras: Array<{ blockId: number; label: string; place: string }>;
  /** Nächte, die nicht zur Debatte stehen */
  fixed: string[];
}

type Provider = "gemini" | "groq" | "openrouter" | "xai";

const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: "gemini-2.0-flash",
  groq: "openai/gpt-oss-120b",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  xai: "grok-2-latest",
};

const SYSTEM = [
  "Du bist ein erfahrener Japan-Reiseplaner und pruefst die Tagesaufteilung einer",
  "16-taegigen Reise Ende Oktober bis Anfang November 2026.",
  "Die Frage ist NICHT die Reihenfolge innerhalb eines Tages, sondern:",
  "Stimmt die Verteilung der Tage auf die Orte?",
  "Achte besonders auf: Orte mit mehr Naechten als Inhalt, Orte mit deutlich mehr",
  "Zielen als Zeit, Tage die aus einem einzigen kurzen Spaziergang bestehen,",
  "und lange Fahrtage direkt hintereinander.",
  "Ein Tag, dessen Ziele alle fusslaeufig beieinander liegen und zusammen unter",
  "vier Stunden brauchen, ist ein halber Tag - sag das deutlich.",
  "Die Prozentangabe je Tag ist das Verhaeltnis von benoetigter zu verfuegbarer",
  "Zeit. Unter 60 Prozent heisst zu leer, ueber 100 Prozent heisst zu voll.",
  "Verwechsle die benoetigte Zeit nie mit der Laenge des Tages.",
  "Wenn du vorschlaegst einen Tag zu streichen, nimm die blockId aus der Liste",
  "der streichbaren Bausteine. Wenn der gewonnene Tag woanders hin soll, nimm die",
  "blockId aus der Liste der Zusatztage. Erfinde keine anderen Nummern.",
  "Die als fest genannten Naechte darfst du nicht antasten.",
  "Hoechstens vier Hinweise, jeder konkret und mit Zahlen aus den Daten begruendet.",
  "Keine allgemeinen Reisetipps. Wenn die Aufteilung stimmt, gib weniger zurueck.",
  "Antworte ausschliesslich mit JSON, ohne Fliesstext.",
].join(" ");

function hhmm(min: number): string {
  return `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, "0")}`;
}

/**
 * Auslastung als Prozentwert.
 *
 * Ohne ihn liest ein Modell "Zeitfenster 11h00 | Inhalt 43h20" als einen Tag mit
 * 43 Stunden und schreibt dann Sätze wie "nur 9 von 31 Zielen bei 43h20 Inhalt".
 * Der Prozentwert macht unmissverständlich, dass es ein Verhältnis ist.
 */
function fillPct(needed: number, available: number): string {
  if (available <= 0) return "kein Zeitfenster";
  return `${Math.round((needed / available) * 100)} % ausgelastet`;
}

function buildPrompt(input: RouteInput): string {
  const days = input.days
    .map((d) => {
      const parts = [
        `Tag ${d.nr} (Baustein ${d.blockId}) ${d.date}: ${d.title}`,
        `Region ${d.region}`,
        d.overnight ? `Nacht ${d.overnight}` : "Abflugtag",
        `Tag ist ${hhmm(d.availableMin)} lang`,
        `alle Ziele zusammen braeuchten ${hhmm(d.neededMin)}`,
        fillPct(d.neededMin, d.availableMin),
        `${d.fitCount} von ${d.totalCount} Zielen passen hinein`,
        d.spreadKm > 0 ? `Ausdehnung ${d.spreadKm.toFixed(1)} km` : "",
        d.blobs.length > 0 ? `Fussgruppen: ${d.blobs.join("; ")}` : "",
        d.oneBlobDay ? "GANZER TAG IST EIN EINZIGER SPAZIERGANG" : "",
      ].filter(Boolean);
      return parts.join(" | ");
    })
    .join("\n");

  const droppable = input.droppable
    .map((c) => `  blockId ${c.blockId}: ${c.label} - ${c.consequence}`)
    .join("\n");
  const extras = input.extras
    .map((e) => `  blockId ${e.blockId}: ${e.label} (zusaetzliche Nacht in ${e.place})`)
    .join("\n");

  return [
    `Route: ${input.variant}`,
    "",
    days,
    "",
    "Streichbare Bausteine:",
    droppable || "  (keine)",
    "",
    "Moegliche Zusatztage:",
    extras || "  (keine)",
    "",
    `Mindestnaechte, die nicht unterschritten werden duerfen: ${input.fixed.join(", ") || "keine"}.`,
    "Ein Zusatztag legt dort eine Nacht OBEN DRAUF, er erfuellt kein Minimum.",
    "",
    'Antworte als JSON: {"tips":[{"kind":"day-change","text":"...",' +
      '"dropBlock":4,"addBlock":101,"days":[4,15]}]}',
    "kind ist day-change, balance, order oder warning.",
    "dropBlock und addBlock duerfen null sein.",
  ].join("\n");
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
    },
  });
}

function extractJson(text: string): unknown | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const raw = fenced ? fenced[1] : text;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
}

async function callGemini(key: string, model: string, prompt: string): Promise<string> {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini antwortete mit ${res.status}.`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

async function callOpenAiStyle(
  base: string, key: string, model: string, prompt: string,
): Promise<string> {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.3,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Anbieter antwortete mit ${res.status}.`);
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  return data.choices?.[0]?.message?.content ?? "";
}

export default async (request: Request): Promise<Response> => {
  const key = process.env.AI_API_KEY;
  const provider = (process.env.AI_PROVIDER ?? "gemini") as Provider;

  if (request.method === "GET") {
    return json({
      ok: true,
      configured: Boolean(key),
      provider: key ? provider : null,
      // Modell mitschicken: Nach einem Deploy ist das der einzige Weg zu sehen,
      // ob AI_PROVIDER/AI_MODEL wirklich angekommen sind.
      model: key ? (process.env.AI_MODEL ?? DEFAULT_MODEL[provider]) : null,
    });
  }
  if (request.method !== "POST") return json({ ok: false, error: "Nur POST." }, 405);
  if (!key) {
    return json({ ok: false, configured: false, error: "Keine KI hinterlegt." }, 503);
  }

  let input: RouteInput;
  try {
    input = (await request.json()) as RouteInput;
    if (!input || !Array.isArray(input.days) || input.days.length === 0) {
      return json({ ok: false, error: "Routendaten fehlen." }, 400);
    }
    input.days = input.days.slice(0, 20);
    input.droppable = (input.droppable ?? []).slice(0, 8);
    input.extras = (input.extras ?? []).slice(0, 8);
    input.fixed = (input.fixed ?? []).slice(0, 8);
  } catch {
    return json({ ok: false, error: "Ungültiger Request-Body." }, 400);
  }

  const model = process.env.AI_MODEL ?? DEFAULT_MODEL[provider];
  try {
    const prompt = buildPrompt(input);
    const text =
      provider === "gemini"
        ? await callGemini(key, model, prompt)
        : await callOpenAiStyle(
            provider === "groq" ? "https://api.groq.com/openai/v1"
            : provider === "xai" ? "https://api.x.ai/v1"
            : "https://openrouter.ai/api/v1",
            key, model, prompt,
          );
    return json({
      ok: true,
      provider,
      model,
      tips: sanitizeRouteTips(extractJson(text), {
        droppable: input.droppable.map((c) => c.blockId),
        extras: input.extras.map((e) => e.blockId),
        dayNumbers: input.days.map((d) => d.nr),
      }),
    });
  } catch (err) {
    return json(
      { ok: false, error: err instanceof Error ? err.message : "Abruf fehlgeschlagen." },
      502,
    );
  }
};

export const config = { path: "/api/route-review" };
