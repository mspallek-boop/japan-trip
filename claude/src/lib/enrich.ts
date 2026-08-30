/**
 * Anbindung an die KI-Anreicherung.
 *
 * Zweck: Ein neu hinzugefügter Ort hat keine Aufenthaltsdauer — und ohne die
 * kann die Tagesrechnung ihn nicht ehrlich einplanen. Die Serverroute schätzt
 * Dauer, Kategorie und Wichtigkeit; übernommen wird nichts automatisch, der
 * Vorschlag landet sichtbar als Schätzung im Ort.
 */

import type { SeedCategory } from "../data/locations";

export interface EnrichCandidate {
  name: string;
  region?: string;
}

export interface EnrichResult {
  name: string;
  durationMin: number;
  category: SeedCategory;
  priority: "must" | "high" | "normal" | "optional";
  reason: string;
}

const API = "/api/enrich";

export class EnrichUnavailableError extends Error {
  readonly configured: boolean;
  constructor(message: string, configured: boolean) {
    super(message);
    this.name = "EnrichUnavailableError";
    this.configured = configured;
  }
}

/** Ist ein Schlüssel hinterlegt? Steuert nur, ob die App die Funktion anbietet. */
export async function enrichStatus(): Promise<{ configured: boolean; provider: string | null }> {
  try {
    const res = await fetch(API);
    if (!res.ok) return { configured: false, provider: null };
    const data = (await res.json()) as { configured?: boolean; provider?: string | null };
    return { configured: Boolean(data.configured), provider: data.provider ?? null };
  } catch {
    return { configured: false, provider: null };
  }
}

export async function enrich(items: EnrichCandidate[]): Promise<EnrichResult[]> {
  const res = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items }),
  });
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; results?: EnrichResult[]; error?: string; configured?: boolean }
    | null;

  if (!res.ok || !data?.ok || !Array.isArray(data.results)) {
    throw new EnrichUnavailableError(
      data?.error ?? `Anreicherung fehlgeschlagen (${res.status}).`,
      data?.configured !== false,
    );
  }
  return data.results;
}
