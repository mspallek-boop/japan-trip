/**
 * Schätzt für neue Orte die Angaben, die die Tagesrechnung braucht:
 * Aufenthaltsdauer, Kategorie, Wichtigkeit und eine kurze Begründung.
 *
 * Warum serverseitig: Der API-Schlüssel gehört in die Netlify-Umgebung, nicht
 * ins Browser-Bundle. Er landet nie im Repository.
 *
 * Anbieterunabhängig. Gesteuert über Umgebungsvariablen:
 *   AI_PROVIDER = gemini | groq | openrouter | xai      (Vorgabe: gemini)
 *   AI_API_KEY  = der Schlüssel des gewählten Anbieters
 *   AI_MODEL    = optional, überschreibt das Standardmodell
 *
 * Ohne Schlüssel antwortet die Route ehrlich mit "nicht eingerichtet", statt
 * Schätzwerte zu erfinden.
 */

interface Candidate {
  name: string;
  region?: string;
  category?: string;
}

interface Enriched {
  /** Name exakt wie übergeben, damit die App zuordnen kann */
  name: string;
  /** Aufenthaltsdauer in Minuten */
  durationMin: number;
  category:
    | "temple" | "nature" | "museum" | "food"
    | "view" | "shopping" | "transport" | "stay";
  priority: "must" | "high" | "normal" | "optional";
  /** Ein Satz, warum diese Dauer realistisch ist */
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
  "Du hilfst bei der Planung einer Japanreise im Oktober und November 2026.",
  "Schätze für jeden genannten Ort, wie lange ein Besuch dort realistisch dauert.",
  "Rechne die Zeit vor Ort, ohne Anfahrt: Warteschlange, Rundgang, Pausen.",
  "Beispiele: kleiner Fotospot 15-20, Stadtviertel zum Bummeln 90-120,",
  "grosser Tempel mit Garten 60-90, Museum 90-120, Restaurant 45-75,",
  "Freizeitpark ein ganzer Tag 300-480.",
  "Kategorie ist genau einer dieser Werte: temple, nature, museum, food, view,",
  "shopping, transport, stay. Andere Woerter sind nicht erlaubt.",
  "Wichtigkeit ist genau einer dieser Werte: must, high, normal, optional.",
  "must nur fuer echte Hauptziele der Reise.",
  "Gib zu jedem Ort die Nummer aus der Liste im Feld id zurueck.",
  "Antworte ausschliesslich mit JSON nach dem vorgegebenen Schema, ohne Fliesstext.",
].join(" ");

function buildPrompt(items: Candidate[]): string {
  const list = items
    .map((c, i) => `${i + 1}. ${c.name}${c.region ? ` [Region: ${c.region}]` : ""}`)
    .join("\n");
  return (
    `Orte:\n${list}\n\n` +
    'Antworte als JSON: {"results":[{"id":1,"durationMin":60,' +
    '"category":"temple","priority":"normal","reason":"..."}]}\n' +
    "Ein Eintrag je Ort, id ist die Nummer aus der Liste."
  );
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

/** Holt das erste JSON-Objekt aus einer Modellantwort, auch mit Code-Fence drumherum. */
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
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    },
  );
  if (!res.ok) throw new Error(`Gemini antwortete mit ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

/** Groq, OpenRouter und xAI sprechen alle das OpenAI-Chat-Format. */
async function callOpenAiStyle(
  base: string, key: string, model: string, prompt: string,
): Promise<string> {
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Anbieter antwortete mit ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

const CATEGORIES = new Set([
  "temple", "nature", "museum", "food", "view", "shopping", "transport", "stay",
]);
const PRIORITIES = new Set(["must", "high", "normal", "optional"]);

/**
 * Modelle liefern Kategorien, die es im Schema nicht gibt ("landmark", "park").
 * Statt sie pauschal auf "view" zu werfen, werden die häufigsten sinnvoll
 * zugeordnet. Alles Unbekannte bleibt "view".
 */
const CATEGORY_ALIAS: Record<string, string> = {
  landmark: "view", sight: "view", viewpoint: "view", photo: "view",
  park: "nature", garden: "nature", mountain: "nature", lake: "nature",
  beach: "nature", waterfall: "nature", onsen: "nature",
  shrine: "temple", temple_shrine: "temple", religious: "temple",
  restaurant: "food", cafe: "food", bar: "food", market: "food",
  gallery: "museum", architecture: "museum", art: "museum",
  store: "shopping", mall: "shopping",
  station: "transport", airport: "transport",
  hotel: "stay", ryokan: "stay", lodging: "stay",
};

/** Ebenso bei der Wichtigkeit: "low"/"medium"/"high" sind verbreitete Ausreisser. */
const PRIORITY_ALIAS: Record<string, string> = {
  low: "optional", medium: "normal", mid: "normal", high: "high",
  essential: "must", top: "must", "nice-to-have": "optional",
};

/** Vergleichsform für Namen: Klammerzusätze und Zeichensetzung raus. */
function normalizeName(v: string): string {
  return v
    .replace(/[[(].*?[\])]/g, "")
    .toLowerCase()
    .replace(/[\s·・.,'"-]/g, "")
    .trim();
}

/** Nimmt nur an, was schemakonform ist. Alles andere fällt weg. */
function sanitize(raw: unknown, items: Candidate[]): Enriched[] {
  const results = (raw as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];

  const byNormalized = new Map(items.map((i) => [normalizeName(i.name), i.name]));
  const seen = new Set<string>();

  return results.flatMap((entry): Enriched[] => {
    const e = entry as Record<string, unknown>;

    // Zuordnung zuerst über die Nummer, dann über den normalisierten Namen.
    const index = Number(e.id ?? e.index);
    let name: string | null =
      Number.isInteger(index) && index >= 1 && index <= items.length
        ? items[index - 1].name
        : null;
    if (!name && typeof e.name === "string") {
      name = byNormalized.get(normalizeName(e.name)) ?? null;
    }
    if (!name || seen.has(name)) return [];

    const duration = Number(e.durationMin);
    if (!Number.isFinite(duration) || duration < 0 || duration > 600) return [];

    const rawCategory = String(e.category ?? "").toLowerCase();
    const category = (CATEGORIES.has(rawCategory)
      ? rawCategory
      : CATEGORY_ALIAS[rawCategory] ?? "view") as Enriched["category"];

    const rawPriority = String(e.priority ?? "").toLowerCase();
    const priority = (PRIORITIES.has(rawPriority)
      ? rawPriority
      : PRIORITY_ALIAS[rawPriority] ?? "normal") as Enriched["priority"];

    seen.add(name);
    return [{
      name,
      durationMin: Math.max(5, Math.round(duration / 5) * 5),
      category,
      priority,
      reason: typeof e.reason === "string" ? e.reason.slice(0, 200) : "",
    }];
  });
}

export default async (request: Request): Promise<Response> => {
  const key = process.env.AI_API_KEY;
  const provider = (process.env.AI_PROVIDER ?? "gemini") as Provider;

  if (request.method === "GET") {
    // Damit die App weiß, ob sie die Funktion anbieten darf.
    return json({
      ok: true,
      configured: Boolean(key),
      provider: key ? provider : null,
      // Modell mitschicken: Nach einem Deploy ist das der einzige Weg zu sehen,
      // ob AI_PROVIDER/AI_MODEL wirklich angekommen sind.
      model: key ? (process.env.AI_MODEL ?? DEFAULT_MODEL[provider]) : null,
    });
  }
  if (request.method !== "POST") {
    return json({ ok: false, error: "Nur POST." }, 405);
  }
  if (!key) {
    return json(
      {
        ok: false,
        configured: false,
        error:
          "Keine KI hinterlegt. In den Netlify-Einstellungen AI_API_KEY setzen " +
          "(und optional AI_PROVIDER). Ohne Schlüssel schätzt die App nichts.",
      },
      503,
    );
  }
  if (!DEFAULT_MODEL[provider]) {
    return json({ ok: false, error: `Unbekannter AI_PROVIDER: ${provider}` }, 400);
  }

  let items: Candidate[];
  try {
    const body = (await request.json()) as { items?: Candidate[] };
    items = (body.items ?? []).filter((i) => typeof i?.name === "string").slice(0, 25);
  } catch {
    return json({ ok: false, error: "Ungültiger Request-Body." }, 400);
  }
  if (items.length === 0) return json({ ok: false, error: "Keine Orte übergeben." }, 400);

  const model = process.env.AI_MODEL ?? DEFAULT_MODEL[provider];
  const prompt = buildPrompt(items);

  try {
    const text =
      provider === "gemini"
        ? await callGemini(key, model, prompt)
        : await callOpenAiStyle(
            provider === "groq" ? "https://api.groq.com/openai/v1"
            : provider === "xai" ? "https://api.x.ai/v1"
            : "https://openrouter.ai/api/v1",
            key, model, prompt,
          );

    const parsed = extractJson(text);
    const results = sanitize(parsed, items);

    if (results.length === 0) {
      return json(
        { ok: false, error: "Die KI lieferte keine verwertbare Antwort.", raw: text.slice(0, 300) },
        502,
      );
    }
    return json({ ok: true, provider, model, results });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Abruf fehlgeschlagen." }, 502);
  }
};

export const config = { path: "/api/enrich" };
