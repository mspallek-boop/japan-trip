/**
 * Ortsgruppen ("Blobs"): was zu Fuß zusammengehört, wird auch zusammen geplant.
 *
 * Der Anlass kommt direkt aus der Liste. In Higashiyama liegen vierzehn
 * Einträge innerhalb von 600 Metern, in Nara sieben, am Shibuya-Kreuz acht.
 * Viele davon sind reine Fotospots: zwanzig Minuten stehen, fünf Minuten
 * weiterlaufen, nächster Punkt. Als vierzehn einzelne Ziele gerechnet, sieht
 * das nach einem unmöglichen Tag aus — als ein Spaziergang gerechnet, ist es
 * ein entspannter Vormittag.
 *
 * Zwei Konsequenzen, die diese Datei möglich macht:
 *
 * 1. **Zusammen bleiben.** Ein Blob wird als Einheit einsortiert. Es kann nicht
 *    passieren, dass drei Punkte einer Gasse eingeplant sind und der vierte,
 *    achtzig Meter weiter, im Überhang landet.
 * 2. **Ehrlich rechnen.** Innerhalb eines Blobs gibt es keine Bahnfahrt und
 *    keine Grundzeit fürs Umsteigen, nur den echten Fußweg entlang einer
 *    kurzen Route.
 */

import { haversineKm } from "./geo";

/** Bis zu dieser Luftlinie gelten zwei Punkte als "im selben Viertel". */
export const WALK_LINK_KM = 0.6;

/** Ab dieser Ausdehnung ist es kein Spaziergang mehr, sondern ein Stadtteil. */
export const MAX_BLOB_SPAN_KM = 2.2;

/** Gehgeschwindigkeit und Umwegfaktor, gleich kalibriert wie `travel.ts`. */
const WALK_KMH = 4.8;
const WALK_DETOUR = 1.3;

export interface Point { lat: number; lng: number }

export function walkMinutes(km: number): number {
  if (!Number.isFinite(km) || km <= 0) return 0;
  return Math.round(((km * WALK_DETOUR) / WALK_KMH) * 60);
}

/**
 * Einfachverkettung: zwei Punkte kommen in dieselbe Gruppe, wenn sie höchstens
 * `linkKm` auseinanderliegen. Damit sich daraus keine Kette quer durch die Stadt
 * bildet, wird ein Kandidat abgelehnt, sobald die Gruppe dadurch weiter als
 * `maxSpanKm` auseinandergezogen würde.
 */
export function clusterByWalk<T extends Point>(
  items: readonly T[],
  linkKm = WALK_LINK_KM,
  maxSpanKm = MAX_BLOB_SPAN_KM,
): T[][] {
  const open = [...items];
  const groups: T[][] = [];

  while (open.length > 0) {
    const group = [open.shift()!];
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < open.length; i++) {
        const cand = open[i];
        const near = group.some(
          (g) => haversineKm(g.lat, g.lng, cand.lat, cand.lng) <= linkKm,
        );
        if (!near) continue;
        const wouldSpan = group.every(
          (g) => haversineKm(g.lat, g.lng, cand.lat, cand.lng) <= maxSpanKm,
        );
        if (!wouldSpan) continue;
        group.push(cand);
        open.splice(i, 1);
        i--;
        grew = true;
      }
    }
    groups.push(group);
  }
  return groups;
}

export function centroid<T extends Point>(items: readonly T[]): Point {
  return {
    lat: items.reduce((s, p) => s + p.lat, 0) / items.length,
    lng: items.reduce((s, p) => s + p.lng, 0) / items.length,
  };
}

/** Größter Abstand innerhalb einer Gruppe — die reale Ausdehnung des Blobs. */
export function spanKm<T extends Point>(items: readonly T[]): number {
  let max = 0;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      max = Math.max(max, haversineKm(items[i].lat, items[i].lng, items[j].lat, items[j].lng));
    }
  }
  return max;
}

export interface WalkPath<T> {
  /** Reihenfolge des Rundgangs */
  order: T[];
  /** reiner Fußweg innerhalb der Gruppe in Minuten */
  walkMin: number;
  entry: Point;
  exit: Point;
  /** Länge des Fußwegs in km, für die Anzeige */
  distanceKm: number;
}

/**
 * Kurzer Rundgang durch eine Gruppe: immer zum nächstgelegenen offenen Punkt.
 * Das ist nicht das mathematische Optimum, liegt bei zehn Punkten in einem
 * Viertel aber dicht daran — und es ist die Reihenfolge, in der ein Mensch
 * tatsächlich laufen würde.
 */
export function walkPath<T extends Point>(items: readonly T[], from: Point | null): WalkPath<T> {
  if (items.length === 0) {
    const zero = { lat: 0, lng: 0 };
    return { order: [], walkMin: 0, entry: zero, exit: zero, distanceKm: 0 };
  }
  const open = [...items];
  const start = from ?? open[0];
  let currentIndex = 0;
  let best = Infinity;
  open.forEach((p, i) => {
    const d = haversineKm(start.lat, start.lng, p.lat, p.lng);
    if (d < best) { best = d; currentIndex = i; }
  });

  const order: T[] = [open.splice(currentIndex, 1)[0]];
  let distanceKm = 0;

  while (open.length > 0) {
    const prev = order[order.length - 1];
    let pick = 0;
    let pickDist = Infinity;
    open.forEach((p, i) => {
      const d = haversineKm(prev.lat, prev.lng, p.lat, p.lng);
      if (d < pickDist) { pickDist = d; pick = i; }
    });
    distanceKm += pickDist;
    order.push(open.splice(pick, 1)[0]);
  }

  return {
    order,
    walkMin: walkMinutes(distanceKm),
    entry: { lat: order[0].lat, lng: order[0].lng },
    exit: { lat: order[order.length - 1].lat, lng: order[order.length - 1].lng },
    distanceKm,
  };
}
