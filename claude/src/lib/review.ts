/**
 * Anbindung an die KI-Routenprüfung.
 *
 * Zwei Ebenen, bewusst getrennt:
 *
 * - `balance.ts` läuft dauernd mit, kostet nichts und weiß sicher, welcher
 *   Tagestausch rechnerisch mehr Ziele unterbringt.
 * - Diese Route fragt einmal auf Knopfdruck nach dem, was keine Rechnung weiß.
 *
 * Sie wird nie von selbst ausgelöst: das Kontingent ist begrenzt, und ein
 * automatischer Abruf bei jedem Rendern hätte es in Minuten verbraucht.
 * Das Ergebnis hängt am Planinhalt und wird pro Sitzung zwischengespeichert.
 */

import { useEffect, useState } from "react";
import { routeBalance } from "./balance";
import { planFor, tradeOf } from "./plan";
import { candidateFor } from "./plan";
import { EXTRA_BLOCKS, FLEX_CANDIDATES, VARIANTS } from "../data/itinerary";
import { resolveLocations } from "./trip";
import { fitDay } from "./dayfit";
import type { UserState } from "./schema";

export interface RouteTip {
  kind: "day-change" | "balance" | "order" | "warning";
  text: string;
  dropBlock: number | null;
  addBlock: number | null;
  days: number[];
}

const API = "/api/route-review";

export interface RouteInput {
  variant: string;
  days: Array<{
    nr: number;
    blockId: number;
    date: string;
    title: string;
    region: string;
    overnight: string | null;
    availableMin: number;
    neededMin: number;
    fitCount: number;
    totalCount: number;
    spreadKm: number;
    blobs: string[];
    oneBlobDay: boolean;
  }>;
  droppable: Array<{ blockId: number; label: string; consequence: string }>;
  extras: Array<{ blockId: number; label: string; place: string }>;
  fixed: string[];
}

/** Verdichtet den kompletten Plan auf das, was für die Tagesfrage zählt. */
export function routeInput(app: UserState): RouteInput {
  const variantId = app.variantId;
  const plan = planFor(app);
  const all = resolveLocations(app, plan);
  const balance = routeBalance(app);

  return {
    variant: VARIANTS[variantId].name,
    days: plan.days.map((day) => {
      const load = balance.days.find((d) => d.blockId === day.blockId)!;
      const fit = fitDay(all, app, variantId, day);
      return {
        nr: day.nr,
        blockId: day.blockId,
        date: day.date,
        title: day.title,
        region: day.region,
        overnight: day.overnight,
        availableMin: load.availableMin,
        neededMin: Math.round(load.neededMin),
        fitCount: load.fitCount,
        totalCount: load.totalCount,
        spreadKm: Number(load.spreadKm.toFixed(1)),
        blobs: fit.blobs.map(
          (b) => `${b.label} (${b.memberIds.length} Ziele, ${b.spanKm.toFixed(1)} km)`,
        ),
        oneBlobDay: load.oneBlobDay,
      };
    }),
    droppable: FLEX_CANDIDATES[variantId]
      .filter((c) => !tradeOf(app).dropped.includes(c.day))
      .map((c) => ({ blockId: c.day, label: c.label, consequence: c.consequence })),
    extras: EXTRA_BLOCKS[variantId].map((e) => ({
      blockId: e.day, label: e.label, place: e.overnight ?? "",
    })),
    fixed: ["Tokio 3 Nächte", "Kyoto 2 Nächte"],
  };
}

/** Gleicher Plan, gleiche Antwort — der Schlüssel hängt am echten Inhalt. */
function cacheKey(input: RouteInput): string {
  return input.days
    .map((d) => `${d.blockId}:${d.fitCount}/${d.totalCount}:${d.neededMin}`)
    .join("|");
}

const cache = new Map<string, RouteTip[]>();
const inFlight = new Map<string, Promise<RouteTip[]>>();

export async function reviewStatus(): Promise<boolean> {
  try {
    const res = await fetch(API);
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function reviewRoute(input: RouteInput): Promise<RouteTip[]> {
  const key = cacheKey(input);
  const hit = cache.get(key);
  if (hit) return hit;
  const running = inFlight.get(key);
  if (running) return running;

  const promise = (async () => {
    const res = await fetch(API, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; tips?: RouteTip[]; error?: string }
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
 * Macht aus einem KI-Hinweis einen anwendbaren Tausch — aber nur, wenn er nach
 * `plan.ts` gültig ist. Ein Vorschlag ohne gültigen Tausch bleibt ein Satz zum
 * Lesen und bekommt keinen Knopf.
 */
export function tradeFromTip(app: UserState, tip: RouteTip) {
  if (tip.dropBlock === null) return null;
  if (!candidateFor(app.variantId, tip.dropBlock)) return null;
  const current = tradeOf(app);
  if (current.dropped.includes(tip.dropBlock)) return null;

  return tip.addBlock === null
    ? { dropped: [tip.dropBlock], added: [] }
    : { dropped: [...current.dropped, tip.dropBlock], added: [...current.added, tip.addBlock] };
}

export function useRouteReview(app: UserState, enabled: boolean) {
  const [tips, setTips] = useState<RouteTip[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = enabled ? routeInput(app) : null;
  const key = input ? cacheKey(input) : "";

  useEffect(() => {
    // Schon Geholtes sofort zeigen, ohne neue Anfrage.
    setTips(key ? cache.get(key) ?? null : null);
    setError(null);
  }, [key]);

  async function load() {
    if (!input || !enabled) return;
    setBusy(true);
    setError(null);
    try {
      setTips(await reviewRoute(input));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Prüfung nicht verfügbar.");
    } finally {
      setBusy(false);
    }
  }

  return { tips, busy, error, load };
}
