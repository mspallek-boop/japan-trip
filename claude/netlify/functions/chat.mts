/**
 * Freier KI-Chat für die Reise.
 *
 * Der Nutzer fragt in eigenen Worten ("suche mehr Torii-Orte entlang der Route")
 * und bekommt eine kurze Antwort plus konkrete Ortsvorschläge zurück. Die App
 * fügt nichts von selbst hinzu — jeder Vorschlag wird erst auf Tipp zum
 * optionalen Ziel. Ohne AI_API_KEY antwortet die Route ehrlich mit
 * "nicht eingerichtet", genau wie /api/optimize.
 */

interface DayCtx {
  nr: number;
  blockId: number;
  title: string;
  region: string;
  overnight?: string | null;
}

interface ChatInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  days?: DayCtx[];
  /** Bereits vorhandene Ortsnamen, damit die KI nichts doppelt vorschlägt. */
  known?: string[];
}

export interface Suggestion {
  name: string;
  region: string;
  category: string;
  lat: number | null;
  lng: number | null;
  priority: "must" | "high" | "normal" | "optional";
  durationMin: number;
  /** Tagesbaustein, auf den der Ort passt (aus der Tagesliste), oder null */
  blockId: number | null;
  reason: string;
}

type Provider = "gemini" | "groq" | "openrouter" | "xai";

const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: "gemini-2.0-flash",
  groq: "openai/gpt-oss-120b",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
  xai: "grok-2-latest",
};

const SYSTEM = [
  "Du bist der Reise-Assistent einer Japan-Reise (20.10.–5.11.2026).",
  "Du kennst die Tagesliste mit Regionen. Antworte kurz auf Deutsch.",
  "Wenn nach Orten gefragt wird, schlage echte, konkrete Orte vor (keine Erfindungen).",
  "Gib für jeden Vorschlag ungefähre Koordinaten (lat/lng in Dezimalgrad) an,",
  "ordne ihn der passenden Region und – wenn möglich – einem blockId aus der",
  "Tagesliste zu. Koordinaten sind Näherungen und werden vom Nutzer in Google",
  "Maps geprüft. Kategorie ist eine von: temple, nature, museum, food, view,",
  "shopping, transport, stay. Priorität ist normalerweise optional.",
  "Schlage höchstens sechs Orte vor und nichts, was schon in der Liste steht.",
  "Antworte ausschließlich mit JSON, ohne Fließtext drumherum.",
].join(" ");

function buildPrompt(input: ChatInput): string {
  const days = (input.days ?? [])
    .map((d) => `blockId ${d.blockId} = Tag ${d.nr}: ${d.title} (${d.region})`)
    .join("\n");
  const history = (input.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "Nutzer" : "Assistent"}: ${m.content}`)
    .join("\n");
  const known = (input.known ?? []).slice(0, 200).join(", ");

  return [
    "Tagesliste der Reise:",
    days || "(keine)",
    "",
    known ? `Bereits vorhandene Orte (nicht doppeln): ${known}` : "",
    history ? `\nBisheriger Verlauf:\n${history}` : "",
    "",
    `Neue Nachricht des Nutzers: ${input.message}`,
    "",
    'Antworte als JSON: {"reply":"kurze Antwort","suggestions":[',
    '{"name":"...","region":"...","category":"temple","lat":35.0,"lng":135.0,',
    '"priority":"optional","durationMin":45,"blockId":5,"reason":"warum es passt"}]}',
    "Wenn keine Orte gemeint sind, gib suggestions als leere Liste zurück.",
  ].filter(Boolean).join("\n");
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
        generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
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
      temperature: 0.4,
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

const CATEGORIES = new Set([
  "temple", "nature", "museum", "food", "view", "shopping", "transport", "stay",
]);
const PRIORITIES = new Set(["must", "high", "normal", "optional"]);

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function sanitize(raw: unknown, input: ChatInput): { reply: string; suggestions: Suggestion[] } {
  const r = raw as { reply?: unknown; suggestions?: unknown[] };
  const reply = typeof r?.reply === "string" ? r.reply.trim().slice(0, 600) : "";
  const validBlocks = new Set((input.days ?? []).map((d) => d.blockId));
  const known = new Set((input.known ?? []).map((n) => n.toLowerCase()));

  const suggestions: Suggestion[] = Array.isArray(r?.suggestions)
    ? r.suggestions.flatMap((entry): Suggestion[] => {
        const e = entry as Record<string, unknown>;
        const name = typeof e.name === "string" ? e.name.trim() : "";
        if (name.length < 2 || name.length > 90) return [];
        if (known.has(name.toLowerCase())) return [];
        const lat = num(e.lat);
        const lng = num(e.lng);
        const category = typeof e.category === "string" && CATEGORIES.has(e.category)
          ? e.category : "view";
        const priority = typeof e.priority === "string" && PRIORITIES.has(e.priority)
          ? (e.priority as Suggestion["priority"]) : "optional";
        const durationMin = Math.min(480, Math.max(15, Math.round(num(e.durationMin) ?? 45)));
        const blockId = num(e.blockId);
        return [{
          name,
          region: typeof e.region === "string" ? e.region.trim().slice(0, 60) : "",
          category,
          lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
          lng: lng !== null && lng >= -180 && lng <= 180 ? lng : null,
          priority,
          durationMin,
          blockId: blockId !== null && validBlocks.has(blockId) ? blockId : null,
          reason: typeof e.reason === "string" ? e.reason.trim().slice(0, 200) : "",
        }];
      }).slice(0, 6)
    : [];

  return { reply, suggestions };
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

  let input: ChatInput;
  try {
    input = (await request.json()) as ChatInput;
    if (!input || typeof input.message !== "string" || input.message.trim().length === 0) {
      return json({ ok: false, error: "Keine Nachricht." }, 400);
    }
    input.message = input.message.slice(0, 500);
  } catch {
    return json({ ok: false, error: "Ungültiger Request-Body." }, 400);
  }

  const model = process.env.AI_MODEL ?? DEFAULT_MODEL[provider];
  try {
    const text =
      provider === "gemini"
        ? await callGemini(key, model, buildPrompt(input))
        : await callOpenAiStyle(
            provider === "groq" ? "https://api.groq.com/openai/v1"
            : provider === "xai" ? "https://api.x.ai/v1"
            : "https://openrouter.ai/api/v1",
            key, model, buildPrompt(input),
          );
    const out = sanitize(extractJson(text), input);
    if (!out.reply && out.suggestions.length === 0) {
      out.reply = "Dazu habe ich gerade nichts Passendes gefunden.";
    }
    return json({ ok: true, provider, model, ...out });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Abruf fehlgeschlagen." }, 502);
  }
};

export const config = { path: "/api/chat" };
