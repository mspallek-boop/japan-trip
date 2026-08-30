/**
 * Bewertet einen Tagesplan und schlägt Verbesserungen vor.
 *
 * Abgrenzung zur eingebauten Logik: `advice.ts` rechnet nach und weiß sicher,
 * was zeitlich passt. Diese Route liefert das, was eine Rechnung nicht wissen
 * kann — Reihenfolge nach Tageslicht und Andrang, sinnvolle Kombinationen,
 * typische Fehler. Sie ersetzt die Rechnung nicht, sie ergänzt sie.
 *
 * Ohne AI_API_KEY antwortet sie ehrlich mit "nicht eingerichtet".
 */

interface Stop {
  name: string;
  category?: string;
  durationMin?: number;
  arrive?: string;
}

interface DayInput {
  nr: number;
  date: string;
  title: string;
  region: string;
  overnight?: string | null;
  transportMin?: number;
  availableMin?: number;
  usedMin?: number;
  stops: Stop[];
  overflow?: string[];
}

export interface Tip {
  /** Art des Hinweises, steuert die Darstellung */
  kind: "order" | "timing" | "swap" | "warning" | "idea";
  /** Ein Satz, was zu tun ist */
  text: string;
  /** Betroffene Orte, sofern eindeutig */
  places: string[];
  /**
   * Nur bei Reihenfolge-Hinweisen: die betroffenen Orte in der empfohlenen
   * Zielreihenfolge. Erlaubt der App, den Vorschlag per Doppelklick anzuwenden.
   */
  apply?: string[];
}

type Provider = "gemini" | "groq" | "openrouter" | "xai";

const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: "gemini-2.0-flash",
  groq: "openai/gpt-oss-120b",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  xai: "grok-2-latest",
};

const SYSTEM = [
  "Du bist ein erfahrener Japan-Reiseplaner und pruefst einen konkreten Tagesplan.",
  "Die Reise faellt auf Ende Oktober und Anfang November 2026.",
  "Sonnenuntergang liegt gegen 17:00, Tempel und Gaerten schliessen oft 16:00 bis 17:00.",
  "Achte auf: sinnvolle Reihenfolge, Licht fuer Fotopunkte, Andrang zu Stosszeiten,",
  "Essenszeiten, Wege die sich doppeln, und Ziele die schlecht zusammenpassen.",
  "Gib hoechstens vier Hinweise, jeder konkret und auf diesen Tag bezogen.",
  "Keine allgemeinen Reisetipps, keine Wiederholung dessen was schon im Plan steht.",
  "Wenn der Tag gut ist, gib weniger oder gar keine Hinweise zurueck.",
  "Antworte ausschliesslich mit JSON, ohne Fliesstext.",
].join(" ");

function buildPrompt(day: DayInput): string {
  const stops = day.stops
    .map((s, i) => {
      const parts = [`${i + 1}. ${s.name}`];
      if (s.arrive) parts.push(`ab ${s.arrive}`);
      if (s.durationMin) parts.push(`${s.durationMin} min`);
      if (s.category) parts.push(s.category);
      return parts.join(", ");
    })
    .join("\n");

  const lines = [
    `Tag ${day.nr} am ${day.date}: ${day.title}`,
    `Region: ${day.region}${day.overnight ? `, Uebernachtung ${day.overnight}` : ""}`,
    day.transportMin ? `Transport zwischen Orten heute: ${day.transportMin} min` : "",
    day.availableMin && day.usedMin
      ? `Zeitfenster: ${day.usedMin} von ${day.availableMin} min verplant`
      : "",
    "",
    "Geplante Stopps in dieser Reihenfolge:",
    stops || "(keine)",
    day.overflow?.length ? `\nPasst nicht mehr hinein: ${day.overflow.join(", ")}` : "",
    "",
    'Antworte als JSON: {"tips":[{"kind":"order","text":"...","places":["..."],"apply":["..."]}]}',
    "kind ist order, timing, swap, warning oder idea.",
    'Bei order, swap und timing: gib in "apply" die betroffenen Stopps mit ihren',
    "exakten Namen aus der Liste oben in der empfohlenen neuen Reihenfolge an,",
    "damit die App den Vorschlag direkt anwenden kann. Sonst lass apply weg.",
  ];
  return lines.filter(Boolean).join("\n");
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

const KINDS = new Set(["order", "timing", "swap", "warning", "idea"]);

function sanitize(raw: unknown, day: DayInput): Tip[] {
  const tips = (raw as { tips?: unknown[] })?.tips;
  if (!Array.isArray(tips)) return [];
  // Nur geplante Stopps taugen für apply — der Überhang steht ja gerade nicht im Tag.
  const stopByName = new Map(day.stops.map((s) => [s.name.toLowerCase(), s.name]));
  const known = new Set(
    [...day.stops.map((s) => s.name), ...(day.overflow ?? [])].map((n) => n.toLowerCase()),
  );

  return tips.flatMap((entry): Tip[] => {
    const e = entry as Record<string, unknown>;
    const text = typeof e.text === "string" ? e.text.trim() : "";
    if (text.length < 10 || text.length > 300) return [];
    const kind = typeof e.kind === "string" && KINDS.has(e.kind)
      ? (e.kind as Tip["kind"]) : "idea";
    // Nur Orte übernehmen, die es an diesem Tag wirklich gibt.
    const places = Array.isArray(e.places)
      ? e.places
          .filter((p): p is string => typeof p === "string")
          .filter((p) => known.has(p.toLowerCase()))
          .slice(0, 4)
      : [];
    // apply nur, wenn mindestens zwei echte, geplante Stopps benannt sind.
    const applyNames = Array.isArray(e.apply)
      ? e.apply
          .filter((p): p is string => typeof p === "string")
          .map((p) => stopByName.get(p.trim().toLowerCase()))
          .filter((n): n is string => typeof n === "string")
      : [];
    const uniqueApply = [...new Set(applyNames)];
    const tip: Tip = { kind, text, places };
    if (uniqueApply.length >= 2) tip.apply = uniqueApply.slice(0, 12);
    return [tip];
  }).slice(0, 4);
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
    return json(
      { ok: false, configured: false, error: "Keine KI hinterlegt." },
      503,
    );
  }

  let day: DayInput;
  try {
    day = (await request.json()) as DayInput;
    if (!day || typeof day.nr !== "number" || !Array.isArray(day.stops)) {
      return json({ ok: false, error: "Tagesdaten fehlen." }, 400);
    }
    day.stops = day.stops.slice(0, 30);
  } catch {
    return json({ ok: false, error: "Ungültiger Request-Body." }, 400);
  }

  const model = process.env.AI_MODEL ?? DEFAULT_MODEL[provider];
  try {
    const text =
      provider === "gemini"
        ? await callGemini(key, model, buildPrompt(day))
        : await callOpenAiStyle(
            provider === "groq" ? "https://api.groq.com/openai/v1"
            : provider === "xai" ? "https://api.x.ai/v1"
            : "https://openrouter.ai/api/v1",
            key, model, buildPrompt(day),
          );
    return json({ ok: true, provider, model, tips: sanitize(extractJson(text), day) });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Abruf fehlgeschlagen." }, 502);
  }
};

export const config = { path: "/api/optimize" };
