/**
 * Holt KI-Hinweise zu einem konkreten Tagesplan.
 *
 * Die Antworten werden im Nutzerzustand nicht gespeichert, sondern nur für die
 * Sitzung im Speicher gehalten: Sie hängen am Plan, und der ändert sich ständig.
 * Ein Ergebnis pro Tag wird gecacht, damit nicht bei jedem Rendern eine neue
 * Anfrage rausgeht — das würde das Kontingent verbrennen.
 */

import { useEffect, useState } from "react";

export interface Tip {
  kind: "order" | "timing" | "swap" | "warning" | "idea";
  text: string;
  places: string[];
  /**
   * Optionale, konkrete Zielreihenfolge (Ortsnamen dieses Tages). Ist sie
   * gesetzt, lässt sich der Vorschlag mit einem Doppelklick anwenden — die
   * genannten Orte werden in genau diese Reihenfolge gebracht.
   */
  apply?: string[];
}

export interface DayInput {
  nr: number;
  date: string;
  title: string;
  region: string;
  overnight?: string | null;
  transportMin?: number;
  availableMin?: number;
  usedMin?: number;
  stops: Array<{ name: string; category?: string; durationMin?: number; arrive?: string }>;
  overflow?: string[];
}

const API = "/api/optimize";

/** Schlüssel über den tatsächlichen Planinhalt: gleicher Plan, gleiche Antwort. */
function cacheKey(day: DayInput): string {
  return [
    day.nr,
    day.stops.map((s) => `${s.name}@${s.arrive ?? ""}`).join("|"),
    (day.overflow ?? []).join("|"),
  ].join("#");
}

const cache = new Map<string, Tip[]>();
const inFlight = new Map<string, Promise<Tip[]>>();

export async function optimizeStatus(): Promise<boolean> {
  try {
    const res = await fetch(API);
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function optimizeDay(day: DayInput): Promise<Tip[]> {
  const key = cacheKey(day);
  const hit = cache.get(key);
  if (hit) return hit;
  const running = inFlight.get(key);
  if (running) return running;

  const promise = (async () => {
    const res = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(day),
    });
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; tips?: Tip[]; error?: string }
      | null;
    if (!res.ok || !data?.ok || !Array.isArray(data.tips)) {
      throw new Error(data?.error ?? `Abruf fehlgeschlagen (${res.status}).`);
    }
    cache.set(key, data.tips);
    return data.tips;
  })().finally(() => inFlight.delete(key));

  inFlight.set(key, promise);
  return promise;
}

/**
 * Lädt die Hinweise für einen Tag. Bewusst nur auf Anforderung: automatisch bei
 * jedem Tagwechsel zu laden würde bei begrenztem Kontingent schnell teuer.
 */
export function useDayTips(day: DayInput | null, enabled: boolean) {
  const [tips, setTips] = useState<Tip[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = day ? cacheKey(day) : "";

  useEffect(() => {
    // Bereits geholte Hinweise sofort zeigen, ohne neue Anfrage.
    setTips(key ? cache.get(key) ?? null : null);
    setError(null);
  }, [key]);

  async function load() {
    if (!day || !enabled) return;
    setBusy(true);
    setError(null);
    try {
      setTips(await optimizeDay(day));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Hinweise nicht verfügbar.");
    } finally {
      setBusy(false);
    }
  }

  return { tips, busy, error, load };
}
