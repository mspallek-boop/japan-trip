/**
 * Client für den freien KI-Chat (`/api/chat`).
 *
 * Der Chat gibt eine kurze Antwort und optionale Ortsvorschläge zurück. Die App
 * übernimmt nichts von selbst — die Vorschläge landen erst auf Tipp als
 * optionale Ziele im Plan. Wie bei `optimize.ts` ist das Kontingent begrenzt,
 * deshalb feuert nur ein bewusstes Absenden eine Anfrage.
 */

export interface ChatSuggestion {
  name: string;
  region: string;
  category: "temple" | "nature" | "museum" | "food" | "view" | "shopping" | "transport" | "stay";
  lat: number | null;
  lng: number | null;
  priority: "must" | "high" | "normal" | "optional";
  durationMin: number;
  blockId: number | null;
  reason: string;
}

export interface ChatDay {
  nr: number;
  blockId: number;
  title: string;
  region: string;
  overnight?: string | null;
}

export interface ChatInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  days?: ChatDay[];
  known?: string[];
}

export interface ChatResult {
  reply: string;
  suggestions: ChatSuggestion[];
}

const API = "/api/chat";

/** Was die KI-Route über sich selbst meldet. */
export interface AiStatus {
  configured: boolean;
  provider: string | null;
  model: string | null;
  /** Route gar nicht erreichbar (lokal ohne Functions, offline, Deploy fehlt). */
  unreachable: boolean;
}

/**
 * Fragt, ob eine KI hinterlegt ist — und welche. Anbieter und Modell werden
 * mitgeliefert, weil das nach einem Deploy die einzige Rückmeldung ist, ob die
 * gesetzten Umgebungsvariablen wirklich angekommen sind.
 */
export async function aiStatus(): Promise<AiStatus> {
  try {
    const res = await fetch(API);
    if (!res.ok) return { configured: false, provider: null, model: null, unreachable: true };
    const d = (await res.json()) as { configured?: boolean; provider?: string; model?: string };
    return {
      configured: Boolean(d.configured),
      provider: d.provider ?? null,
      model: d.model ?? null,
      unreachable: false,
    };
  } catch {
    return { configured: false, provider: null, model: null, unreachable: true };
  }
}

export async function chatStatus(): Promise<boolean> {
  return (await aiStatus()).configured;
}

export async function sendChat(input: ChatInput): Promise<ChatResult> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; reply?: string; suggestions?: ChatSuggestion[]; error?: string }
    | null;
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error ?? `Abruf fehlgeschlagen (${res.status}).`);
  }
  return {
    reply: data.reply ?? "",
    suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
  };
}
