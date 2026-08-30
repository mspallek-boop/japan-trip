/**
 * Eine einzige Stelle, an der ein Tag durchgerechnet wird.
 *
 * Vorher rief jede Ansicht `dayFeasibility` selbst auf — mit acht
 * Positionsparametern, von denen hinten gern welche fehlten. „Heute" rechnete
 * mit Pausen und Handreihenfolge, Reiseansicht und Vorschlagsrechnung ohne.
 * Damit empfahl die App Verschiebungen auf Basis eines Plans, den der Nutzer
 * nirgends sah. Wer einen Tag bewerten will, geht ab jetzt hier durch.
 */

import { dayFeasibility, dayWindow, type Break, type DayFeasibility } from "./feasibility";
import { AIRPORT_DEADLINE, type VariantId } from "../data/itinerary";
import type { EffectiveDay } from "./plan";
import type { UserState } from "./schema";
import type { ResolvedLocation } from "./trip";

/**
 * Schlüssel für tagesbezogene Einstellungen.
 *
 * Bewusst mit Variante davor: Baustein 6 ist in Variante 2 ein Nara-Tag und in
 * Variante 3 ein Kyoto-Tag. Ohne die Variante im Schlüssel wandert eine für
 * Kyoto gesetzte Losgeh-Zeit beim Variantenwechsel auf Nara.
 */
export function dayKey(variantId: VariantId, blockId: number): string {
  return `${variantId}:${blockId}`;
}

/** Losgeh-Zeit dieses Tages, sofern der Nutzer eine gesetzt hat. */
export function dayStartFor(
  app: UserState, variantId: VariantId, blockId: number,
): string | null {
  return app.dayStart?.[dayKey(variantId, blockId)] ?? null;
}

/** Pausen dieses Tages. */
export function breaksFor(
  app: UserState, variantId: VariantId, blockId: number,
): Break[] | undefined {
  return app.dayBreaks?.[dayKey(variantId, blockId)];
}

/**
 * Handreihenfolge dieses Tages.
 *
 * Kein Rückfall auf den alten, variantenlosen Schlüssel: Der wäre für beide
 * Varianten derselbe und würde eine Kyoto-Reihenfolge auf den Nara-Tag legen.
 * Altbestände werden stattdessen einmalig beim Laden auf die Variante gehoben,
 * unter der sie entstanden sind (siehe `migrateDayOrder` in `store.ts`).
 */
export function orderFor(
  app: UserState, variantId: VariantId, blockId: number,
): string[] | undefined {
  return app.dayOrder?.[dayKey(variantId, blockId)];
}

export function windowFor(day: EffectiveDay, app: UserState, variantId: VariantId) {
  return dayWindow({
    isDeparture: day.isDeparture,
    isArrival: day.nr === 1,
    arrivalTime: app.arrivalTime,
    airportDeadline: AIRPORT_DEADLINE,
    startOverride: dayStartFor(app, variantId, day.blockId),
  });
}

/**
 * Der kanonische Weg, einen Tag zu bewerten: Fenster, Handreihenfolge und
 * Pausen kommen immer mit. Jede Ansicht sieht damit dieselbe Rechnung.
 */
export function fitDay(
  all: ResolvedLocation[],
  app: UserState,
  variantId: VariantId,
  day: EffectiveDay,
): DayFeasibility {
  return dayFeasibility(
    all, variantId, day.blockId, day.overnight, day.date,
    windowFor(day, app, variantId),
    orderFor(app, variantId, day.blockId),
    breaksFor(app, variantId, day.blockId),
  );
}
