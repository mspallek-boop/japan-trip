/**
 * Der reale Reisekalender.
 *
 * `itinerary.ts` beschreibt 17 Tagesbausteine. Die Flugbuchung gibt aber nur
 * 16 Reisetage her (Landung 20.10. 17:30, Abflug 04.11. 14:20). Mindestens ein
 * Baustein wird deshalb gestrichen - interaktiv in der Roadmap, nicht von der
 * App vorentschieden. Erst dieser Selektor erzeugt daraus Daten, Tagesnummern
 * und die Nächtezählung.
 *
 * Streichen allein verschiebt nur den Kalender. Deshalb gibt es die
 * Gegenrichtung: Wer einen zweiten Baustein streicht, darf dafür einen
 * **Zusatzbaustein** aktivieren (`EXTRA_BLOCKS`) und den gewonnenen Tag dort
 * einsetzen, wo er gebraucht wird. Die Zahl der Reisetage bleibt immer 16:
 *
 *     gestrichen = hinzugefügt + 1
 */

import {
  EXTRA_BLOCKS, FLEX_CANDIDATES, TRIP_DATES, VARIANTS,
  type DayPlan, type ExtraBlock, type FlexCandidate, type VariantId,
} from "../data/itinerary";
import type { UserState } from "./schema";

export interface EffectiveDay extends DayPlan {
  /** realer Reisetag 1..16 */
  nr: number;
  date: string;
  /** Baustein-Nummer, unveränderlich */
  blockId: number;
  /** z. B. "Tokio 2/3", leer am Abflugtag */
  overnightLabel: string | null;
  /** Bausteine, deren Orte an diesem Tag mitlaufen */
  foldedFrom: number[];
  isDeparture: boolean;
  /** Tag, der nur durch einen Tausch existiert */
  isExtra: boolean;
}

/** Was der Nutzer getauscht hat: gestrichene und dafür gewonnene Bausteine. */
export interface DayTrade {
  dropped: number[];
  added: number[];
}

export interface EffectivePlan {
  variantId: VariantId;
  /** erster gestrichener Baustein - für Anzeigen, die nur einen kennen */
  droppedDay: number;
  droppedDays: number[];
  addedBlocks: number[];
  days: EffectiveDay[];
  candidates: FlexCandidate[];
  extras: ExtraBlock[];
  /** Nächte pro Ort, in Reihenfolge des Auftretens */
  nights: Array<{ place: string; count: number }>;
  totalNights: number;
}

export function defaultDroppedDay(variantId: VariantId): number {
  return FLEX_CANDIDATES[variantId][0].day;
}

export function candidateFor(variantId: VariantId, day: number): FlexCandidate | null {
  return FLEX_CANDIDATES[variantId].find((c) => c.day === day) ?? null;
}

/**
 * Bringt jede Eingabeform auf einen gültigen Tausch. Ungültiges wird nicht
 * abgelehnt, sondern auf den nächstliegenden gültigen Stand zurückgeführt —
 * ein defekter gespeicherter Zustand darf die App nie leer laufen lassen.
 */
export function normalizeTrade(
  variantId: VariantId,
  input: number | number[] | DayTrade | null,
): DayTrade {
  const candidates = FLEX_CANDIDATES[variantId];
  const extras = EXTRA_BLOCKS[variantId];

  const rawDropped =
    input === null ? []
    : typeof input === "number" ? [input]
    : Array.isArray(input) ? input
    : input.dropped;
  const rawAdded =
    input !== null && !Array.isArray(input) && typeof input !== "number"
      ? input.added
      : [];

  // Nur echte Kandidaten, keine Doppelnennungen, stabile Reihenfolge.
  const dropped = [...new Set(rawDropped)].filter((d) =>
    candidates.some((c) => c.day === d),
  );
  const added = [...new Set(rawAdded)].filter((a) => extras.some((e) => e.day === a));

  // Ohne Streichung greift die Vorauswahl.
  if (dropped.length === 0) return { dropped: [defaultDroppedDay(variantId)], added: [] };

  // Man darf höchstens einen Tag weniger einsetzen als man gestrichen hat: der
  // erste gestrichene Tag deckt den 16-Tage-Flug ab, jeder weitere gibt einen
  // Zusatztag frei. Zu viele Zusatztage fallen weg. Weniger einzusetzen ist
  // dagegen erlaubt — das ist der Zwischenstand "Tag frei, aber noch nicht
  // vergeben", ohne den man im Panel nie einen Zusatztag anwählen könnte.
  const allowedAdds = Math.max(0, dropped.length - 1);
  if (added.length > allowedAdds) return { dropped, added: added.slice(0, allowedAdds) };
  return { dropped, added };
}

/** Der gespeicherte Tausch des Nutzers, inklusive Rückfall auf das Altfeld. */
export function tradeOf(app: UserState, variantId: VariantId = app.variantId): DayTrade {
  const stored = app.dayTrade?.[variantId];
  if (stored) return normalizeTrade(variantId, stored);
  return normalizeTrade(variantId, app.droppedDay[variantId] ?? null);
}

/** Kurzform für die Ansichten: Plan direkt aus dem Nutzerzustand. */
export function planFor(app: UserState, variantId: VariantId = app.variantId): EffectivePlan {
  return buildPlan(variantId, tradeOf(app, variantId));
}

export function buildPlan(
  variantId: VariantId,
  dropped: number | number[] | DayTrade | null,
  added: number[] = [],
): EffectivePlan {
  const candidates = FLEX_CANDIDATES[variantId];
  const extras = EXTRA_BLOCKS[variantId];
  const trade = normalizeTrade(
    variantId,
    typeof dropped === "number" || Array.isArray(dropped)
      ? { dropped: Array.isArray(dropped) ? dropped : [dropped], added }
      : dropped,
  );
  const droppedSet = new Set(trade.dropped);

  const kept: DayPlan[] = VARIANTS[variantId].days.filter((d) => !droppedSet.has(d.day));

  // Zusatzbausteine hinter ihren Anker setzen. Ist der Anker selbst gestrichen,
  // rutscht der Zusatztag an dessen Stelle statt zu verschwinden.
  for (const day of trade.added) {
    const block = extras.find((e) => e.day === day)!;
    const at = kept.findIndex((d) => d.day > block.after);
    kept.splice(at === -1 ? kept.length : at, 0, block);
  }

  const days: EffectiveDay[] = kept.slice(0, TRIP_DATES.length).map((d, i) => ({
    ...d,
    nr: i + 1,
    date: TRIP_DATES[i],
    blockId: d.day,
    overnightLabel: null,
    foldedFrom: trade.dropped.filter(
      (x) => candidates.find((c) => c.day === x)?.foldInto === d.day,
    ),
    isDeparture: i === Math.min(kept.length, TRIP_DATES.length) - 1,
    isExtra: extras.some((e) => e.day === d.day),
  }));

  // Nächte zählen: aufeinanderfolgende gleiche Übernachtungsorte gruppieren
  const nights: Array<{ place: string; count: number }> = [];
  for (const d of days) {
    if (!d.overnight) continue;
    const last = nights[nights.length - 1];
    if (last && last.place === d.overnight) last.count++;
    else nights.push({ place: d.overnight, count: 1 });
  }

  let runPlace: string | null = null;
  let runIndex = 0;
  for (const d of days) {
    if (!d.overnight) { d.overnightLabel = null; continue; }
    if (d.overnight !== runPlace) { runPlace = d.overnight; runIndex = 1; }
    else runIndex++;
    const total = nights.find((n) => n.place === d.overnight)?.count ?? 1;
    d.overnightLabel = total > 1 ? `${d.overnight} ${runIndex}/${total}` : d.overnight;
  }

  return {
    variantId,
    droppedDay: trade.dropped[0],
    droppedDays: trade.dropped,
    addedBlocks: trade.added,
    days,
    candidates,
    extras,
    nights,
    totalNights: days.filter((d) => d.overnight).length,
  };
}

/**
 * Bildet eine Baustein-Nummer auf den Baustein ab, an dem sie real stattfindet.
 * Ein gestrichener Tag wird auf sein Fold-Ziel gelegt, oder auf `null`, wenn
 * seine Orte ehrlich entfallen.
 */
export function resolveBlock(plan: EffectivePlan, block: number | null): number | null {
  if (block === null) return null;
  if (!plan.droppedDays.includes(block)) return block;
  const target = plan.candidates.find((c) => c.day === block)?.foldInto ?? null;
  // Fold-Ziel könnte selbst gestrichen sein: dann eine Stufe weiter folgen.
  return target !== null && plan.droppedDays.includes(target)
    ? plan.candidates.find((c) => c.day === target)?.foldInto ?? null
    : target;
}

export function dayByBlock(plan: EffectivePlan, block: number): EffectiveDay | null {
  return plan.days.find((d) => d.blockId === block) ?? null;
}

export function dayByDate(plan: EffectivePlan, date: string): EffectiveDay | null {
  return plan.days.find((d) => d.date === date) ?? null;
}
