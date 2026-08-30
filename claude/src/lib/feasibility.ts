/**
 * Rechnet aus, was an einem Tag wirklich zu schaffen ist.
 *
 * Die Tages-Hinweise aus `CLAUDE.md` sind Regionsbündel ("Tokio 15-16"), keine
 * Tagespläne. Ohne Rechnung landen dann 25 Ziele auf einem Tag — das ist keine
 * Roadmap, sondern eine Wunschliste.
 *
 * Deshalb: Weg + Aufenthalt aufaddieren, gegen das reale Tagesfenster abzüglich
 * der Transportabschnitte halten und ehrlich trennen zwischen dem, was passt,
 * und dem, was nicht mehr passt. Nichts wird gelöscht, nur einsortiert.
 *
 * Geplant wird nicht in einzelnen Punkten, sondern in **Blobs**: alles, was
 * fußläufig beieinanderliegt, ist ein Spaziergang und wird als Einheit
 * einsortiert (siehe `cluster.ts`). Vierzehn Fotospots in Higashiyama sind
 * keine vierzehn Anfahrten, sondern eine.
 */

import { haversineKm } from "./geo";
import { travelMinutes, type TravelMode } from "./travel";
import { sunTimes } from "./sun";
import { locationsForDay, segmentsForDay, type ResolvedLocation } from "./trip";
import { clusterByWalk, spanKm, walkPath, type Point } from "./cluster";
import type { VariantId } from "../data/itinerary";
import { hub } from "../data/hubs";

/** Realistisches Zeitfenster für Besichtigungen an einem normalen Tag. */
export const DAY_START = 9 * 60;
export const DAY_END = 20 * 60 + 30;

/**
 * Der erste und der letzte Tag sind keine normalen Tage: Am Ankunftstag beginnt
 * nach der Landung eine lange Anreise, am Abflugtag ist um die Mittagszeit
 * Schluss. Ohne diese Grenzen hält die Rechnung den Abflugtag für einen Tag mit
 * viel Luft und würde ihm Ziele zuschieben.
 */
export function dayWindow(opts: {
  isDeparture?: boolean;
  isArrival?: boolean;
  arrivalTime?: string | null;
  airportDeadline?: string;
  /** Vom Nutzer gesetzte Losgeh-Zeit ("HH:MM"), überschreibt den Standardbeginn. */
  startOverride?: string | null;
}): { start: number; end: number } {
  const end =
    opts.isDeparture ? toMinutes(opts.airportDeadline ?? "11:20") : DAY_END;
  // Der natürliche Beginn: 9 Uhr, am Ankunftstag erst nach Landung + Immigration.
  const floor = opts.isArrival
    ? Math.min(toMinutes(opts.arrivalTime ?? "17:30") + 75, end)
    : DAY_START;

  let start = floor;
  /**
   * Eine eigene Losgeh-Zeit darf den Tag später beginnen lassen, aber nie früher
   * als das, was physisch geht: Am Ankunftstag ist das die Landung plus
   * Immigration und Gepäck. Ohne diese Untergrenze ließe sich der Tag auf 09:00
   * stellen und die App würde Ziele vor der Landung einplanen.
   */
  const override = parseClock(opts.startOverride);
  if (override !== null) start = Math.min(Math.max(override, floor), end);

  return { start, end };
}

/**
 * "HH:MM" zu Minuten, oder `null` wenn es keine echte Uhrzeit ist. Bewusst
 * strenger als ein Regex auf Ziffern: "12:99" ist keine Uhrzeit und darf nicht
 * still als 13:39 durchrutschen, während das Eingabefeld sie leer anzeigt.
 */
function parseClock(hhmm: string | null | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

const PRIORITY_RANK = { must: 0, high: 1, normal: 2, optional: 3 } as const;

export interface PlannedStop {
  location: ResolvedLocation;
  /** Weg vom vorherigen Halt in Minuten */
  travelMin: number;
  /** Ankunft und Abfahrt als Minuten seit Mitternacht */
  arrive: number;
  depart: number;
  /** Aussichts- oder Naturziel, das erst nach Sonnenuntergang dran wäre */
  afterDark: boolean;
  /** Blob, zu dem dieser Halt gehört. `null` = einzeln stehendes Ziel. */
  blobId: string | null;
}

/** Eine fußläufige Ortsgruppe, so wie sie an diesem Tag geplant ist. */
export interface DayBlob {
  id: string;
  /** Sprechender Name: das prägendste Ziel der Gruppe */
  label: string;
  memberIds: string[];
  /** Indizes in `stops`, von .. bis einschließlich */
  fromIndex: number;
  toIndex: number;
  /** reiner Fußweg innerhalb der Gruppe */
  walkMin: number;
  walkKm: number;
  /** größter Abstand zweier Ziele der Gruppe */
  spanKm: number;
  /** reine Aufenthaltszeit aller Ziele der Gruppe */
  dwellMin: number;
  arrive: number;
  depart: number;
  /** kurze Aussichts- und Fotopunkte in der Gruppe */
  photoSpots: number;
}

export type Verdict = "entspannt" | "machbar" | "sportlich" | "unrealistisch";

export interface DayFeasibility {
  /** Was rechnerisch in den Tag passt, in sinnvoller Reihenfolge mit Uhrzeiten */
  stops: PlannedStop[];
  /** Fußläufige Gruppen mit mehr als einem Ziel, in Reihenfolge des Tages */
  blobs: DayBlob[];
  /** Was nicht mehr hineinpasst, nach Priorität sortiert */
  overflow: ResolvedLocation[];
  /** Belegte Minuten der eingeplanten Kette */
  usedMin: number;
  /** Wege vor Ort zwischen den Zielen */
  localTravelMin: number;
  /** davon reiner Fußweg innerhalb der Blobs */
  walkMin: number;
  /** Reine Aufenthaltszeit an den Zielen */
  dwellMin: number;
  /** Verfügbare Minuten nach Abzug der Transportabschnitte */
  availableMin: number;
  transportMin: number;
  /** Summe der eingetragenen Pausen */
  breakMin: number;
  /** Minuten, die alle Ziele zusammen bräuchten */
  neededMin: number;
  verdict: Verdict;
  /** Genutztes Zeitfenster in Minuten seit Mitternacht */
  windowStart: number;
  windowEnd: number;
  /** Startpunkt der Rechnung, meist die Unterkunft */
  origin: { lat: number; lng: number } | null;
  /** Wie an diesem Tag zwischen den Zielen gependelt wird */
  mode: TravelMode;
}

type Placed = ResolvedLocation & { lat: number; lng: number };

function rank(l: ResolvedLocation): number {
  return PRIORITY_RANK[l.priority] * 1000 + l.order;
}

/** Weg zwischen zwei Punkten, abhängig davon, wie man an diesem Tag unterwegs ist. */
function legMinutes(a: Point | null, b: Point, mode: TravelMode): number {
  if (!a) return 0;
  return travelMinutes(haversineKm(a.lat, a.lng, b.lat, b.lng), mode);
}

interface GroupLeg {
  order: Placed[];
  /** Anfahrt zum ersten Ziel der Gruppe */
  approachMin: number;
  /** Fußweg innerhalb der Gruppe */
  walkMin: number;
  walkKm: number;
  dwellMin: number;
  exit: Point;
}

/** Was eine Gruppe kostet, wenn man von `prev` kommend hineinläuft. */
function groupLeg(members: readonly Placed[], prev: Point | null, mode: TravelMode): GroupLeg {
  const path = walkPath(members, prev);
  return {
    order: path.order,
    approachMin: legMinutes(prev, path.entry, mode),
    walkMin: path.walkMin,
    walkKm: path.distanceKm,
    dwellMin: members.reduce((s, m) => s + m.durationMin, 0),
    exit: path.exit,
  };
}

/** Gesamtdauer einer Kette aus Gruppen: Anfahrten, Fußwege und Aufenthalte. */
function chainCost(chain: Placed[][], origin: Point | null, mode: TravelMode): number {
  let total = 0;
  let prev = origin;
  for (const group of chain) {
    const leg = groupLeg(group, prev, mode);
    total += leg.approachMin + leg.walkMin + leg.dwellMin;
    prev = leg.exit;
  }
  return total;
}

/**
 * Fügt eine Gruppe an der Stelle ein, die den geringsten Umweg kostet.
 * Das hält die Kette geografisch sinnvoll, ohne die Priorität aufzugeben.
 */
function bestInsertion(
  chain: Placed[][],
  candidate: Placed[],
  origin: Point | null,
  mode: TravelMode,
): { chain: Placed[][]; cost: number } {
  let best: Placed[][] = [...chain, candidate];
  let bestCost = chainCost(best, origin, mode);
  for (let i = 0; i < chain.length; i++) {
    const next = [...chain.slice(0, i), candidate, ...chain.slice(i)];
    const cost = chainCost(next, origin, mode);
    if (cost < bestCost) {
      best = next;
      bestCost = cost;
    }
  }
  return { chain: best, cost: bestCost };
}

/** Das prägendste Ziel einer Gruppe: erst Priorität, dann Aufenthaltsdauer. */
function anchorOf(members: readonly Placed[]): Placed {
  return [...members].sort(
    (a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.durationMin - a.durationMin,
  )[0];
}

/**
 * Name für eine Gruppe. Ein Viertel beschreibt einen Spaziergang besser als das
 * größte Einzelziel darin: "Higashiyama-ku" sagt mehr als "Nishiki-Markt".
 * Deshalb gewinnen Einträge, deren Koordinate ein Gebiet meint (`precision: "area"`).
 */
function labelOf(members: readonly Placed[]): string {
  const areas = members.filter((m) => m.precision === "area");
  const pick = areas.length > 0 ? anchorOf(areas) : anchorOf(members);
  return pick.short?.trim() || pick.name;
}

/** Was `packDay` braucht, um einen Tag zu füllen. */
export interface PackOptions {
  /** Minuten, die für Ziele und Wege übrig sind */
  availableMin: number;
  /** Beginn der Uhrzeitvergabe, Minuten seit Mitternacht */
  windowStart: number;
  mode: TravelMode;
  /** Startpunkt, meist die Unterkunft. `null` = erstes Ziel ist der Start. */
  origin: Point | null;
  /** Sonnenuntergang in Minuten seit Mitternacht */
  sunsetMin: number;
  /** nur für die Blob-IDs */
  blockId: number;
  /**
   * Vom Nutzer festgelegte Reihenfolge (Ort-IDs). Ist sie gesetzt, gewinnt sie
   * über den Optimierer: die Ziele stehen genau so, wie sie gezogen oder per
   * KI-Vorschlag angewendet wurden. Blobs entfallen dann bewusst — die Kette
   * ist eine bewusste Sequenz, keine automatisch gebündelte Gruppe.
   */
  manualOrder?: readonly string[];
  /** Eingetragene Pausen: hinter Ziel `afterId` kostet der Tag `min` Minuten mehr. */
  breaks?: readonly Break[];
}

export interface Break {
  afterId: string;
  min: number;
}

/** Pausen je Ziel-ID zusammenfassen. */
function breakMap(breaks: readonly Break[] | undefined): Map<string, number> {
  const map = new Map<string, number>();
  for (const b of breaks ?? []) map.set(b.afterId, (map.get(b.afterId) ?? 0) + b.min);
  return map;
}

export interface PackResult {
  stops: PlannedStop[];
  blobs: DayBlob[];
  overflow: ResolvedLocation[];
  usedMin: number;
  neededMin: number;
  localTravelMin: number;
  walkMin: number;
  dwellMin: number;
  origin: Point | null;
}

/**
 * Der Kern: eine Liste Ziele in ein Zeitbudget packen.
 *
 * Bewusst getrennt von `dayFeasibility`, weil dieselbe Rechnung auch für einen
 * Tag gebraucht wird, den es noch gar nicht gibt — die Bilanz in `balance.ts`
 * fragt damit, wie viel ein zusätzlicher Stadttag aufnehmen würde.
 */
export function packDay(goals: ResolvedLocation[], opts: PackOptions): PackResult {
  if (opts.manualOrder && opts.manualOrder.length > 0) return packManual(goals, opts);
  const { availableMin, windowStart: start, mode, sunsetMin: sunset, blockId } = opts;
  const placed = goals.filter((l): l is Placed => l.lat !== null && l.lng !== null);
  // Ohne BEIDE Koordinaten lässt sich nichts rechnen. Nur `lat === null` zu
  // prüfen ließ Orte mit halber Koordinate durch beide Filter fallen — sie
  // verschwanden still aus dem Tag.
  const unplaceable = goals.filter((l) => l.lat === null || l.lng === null);

  const origin =
    opts.origin ?? (placed.length > 0 ? { lat: placed[0].lat, lng: placed[0].lng } : null);

  // Fußläufig Zusammengehöriges bleibt zusammen; wichtige Gruppen zuerst.
  const groups = clusterByWalk(placed).sort(
    (a, b) => rank(anchorOf(a)) - rank(anchorOf(b)),
  );

  let chain: Placed[][] = [];
  let used = 0;
  const overflow: ResolvedLocation[] = [];

  for (const group of groups) {
    // Passt die Gruppe nicht ganz, wird sie von hinten gekürzt statt verworfen:
    // die unwichtigsten Ziele der Gruppe fallen zuerst.
    const byImportance = [...group].sort((a, b) => rank(a) - rank(b));
    let taken = byImportance;
    let attempt = bestInsertion(chain, taken, origin, mode);

    while (taken.length > 0 && attempt.cost > availableMin) {
      taken = taken.slice(0, -1);
      if (taken.length === 0) break;
      attempt = bestInsertion(chain, taken, origin, mode);
    }

    if (taken.length === 0) {
      overflow.push(...byImportance);
      continue;
    }
    chain = attempt.chain;
    used = attempt.cost;
    overflow.push(...byImportance.slice(taken.length));
  }

  // Ohne Koordinate lässt sich nichts rechnen — ehrlich in den Überhang.
  overflow.push(...unplaceable);

  const pauses = breakMap(opts.breaks);
  const stops: PlannedStop[] = [];
  const blobs: DayBlob[] = [];
  let clock = start;
  let prev: Point | null = origin;
  let walkTotal = 0;

  chain.forEach((group, gi) => {
    const leg = groupLeg(group, prev, mode);
    const blobId = group.length > 1 ? `blob-${blockId}-${gi}` : null;
    const fromIndex = stops.length;
    const blobStart = clock + leg.approachMin;

    leg.order.forEach((loc, i) => {
      // Erster Halt der Gruppe: Anfahrt. Danach nur noch Fußweg.
      const travel =
        i === 0
          ? leg.approachMin
          : Math.max(
              1,
              Math.round(
                (leg.walkMin * haversineKm(leg.order[i - 1].lat, leg.order[i - 1].lng, loc.lat, loc.lng)) /
                  Math.max(leg.walkKm, 1e-9),
              ),
            );
      clock += travel;
      const arrive = clock;
      clock += loc.durationMin;
      // Eine hinter diesem Ziel eingetragene Pause verschiebt alles Folgende.
      clock += pauses.get(loc.id) ?? 0;
      stops.push({
        location: loc,
        travelMin: travel,
        arrive,
        depart: arrive + loc.durationMin,
        afterDark: arrive > sunset && (loc.category === "view" || loc.category === "nature"),
        blobId,
      });
    });

    walkTotal += leg.walkMin;
    if (blobId) {
      blobs.push({
        id: blobId,
        label: labelOf(group),
        memberIds: leg.order.map((m) => m.id),
        fromIndex,
        toIndex: stops.length - 1,
        walkMin: leg.walkMin,
        walkKm: leg.walkKm,
        spanKm: spanKm(group),
        dwellMin: leg.dwellMin,
        arrive: blobStart,
        depart: clock,
        photoSpots: group.filter((m) => m.category === "view" && m.durationMin <= 30).length,
      });
    }
    prev = leg.exit;
  });

  const neededMin = chainCost(
    clusterByWalk(placed).sort((a, b) => rank(anchorOf(a)) - rank(anchorOf(b))),
    origin,
    mode,
  );

  return {
    stops,
    blobs,
    overflow: overflow.sort((a, b) => rank(a) - rank(b)),
    usedMin: used,
    neededMin,
    localTravelMin: stops.reduce((sum, s) => sum + s.travelMin, 0),
    walkMin: walkTotal,
    dwellMin: stops.reduce((sum, s) => sum + s.location.durationMin, 0),
    origin,
  };
}

/**
 * Packt den Tag in genau der Reihenfolge, die der Nutzer festgelegt hat. Ziele
 * ohne Position und alles, was nach dem Zeitfenster keinen Platz mehr hat,
 * wandern ehrlich in den Überhang — aber nichts wird umsortiert.
 */
function packManual(goals: ResolvedLocation[], opts: PackOptions): PackResult {
  const { availableMin, windowStart: start, mode, sunsetMin: sunset, manualOrder } = opts;
  const placed = goals.filter((l): l is Placed => l.lat !== null && l.lng !== null);
  // Ohne BEIDE Koordinaten lässt sich nichts rechnen. Nur `lat === null` zu
  // prüfen ließ Orte mit halber Koordinate durch beide Filter fallen — sie
  // verschwanden still aus dem Tag.
  const unplaceable = goals.filter((l) => l.lat === null || l.lng === null);

  const origin =
    opts.origin ?? (placed.length > 0 ? { lat: placed[0].lat, lng: placed[0].lng } : null);

  // Erst die vom Nutzer sortierten Ziele in seiner Reihenfolge, danach alles,
  // was er (noch) nicht angefasst hat, in der bisherigen Priorität.
  const pos = new Map<string, number>((manualOrder ?? []).map((id, i) => [id, i]));
  const ordered = [...placed].sort((a, b) => {
    const ra = pos.has(a.id) ? pos.get(a.id)! : Number.MAX_SAFE_INTEGER;
    const rb = pos.has(b.id) ? pos.get(b.id)! : Number.MAX_SAFE_INTEGER;
    return ra - rb || rank(a) - rank(b);
  });

  const pauses = breakMap(opts.breaks);
  const stops: PlannedStop[] = [];
  const overflow: ResolvedLocation[] = [];
  let clock = start;
  let used = 0;
  let localTravel = 0;
  let prev: Point | null = origin;
  let full = false;

  for (const loc of ordered) {
    const travel = legMinutes(prev, loc, mode);
    const cost = travel + loc.durationMin;
    // Sobald ein Ziel nicht mehr ins Fenster passt, kippt der Rest in den Überhang.
    if (full || used + cost > availableMin) {
      full = true;
      overflow.push(loc);
      continue;
    }
    used += cost;
    localTravel += travel;
    clock += travel;
    const arrive = clock;
    clock += loc.durationMin;
    clock += pauses.get(loc.id) ?? 0;
    stops.push({
      location: loc,
      travelMin: travel,
      arrive,
      depart: arrive + loc.durationMin,
      afterDark: arrive > sunset && (loc.category === "view" || loc.category === "nature"),
      blobId: null,
    });
    prev = { lat: loc.lat, lng: loc.lng };
  }

  overflow.push(...unplaceable);

  // Was die volle gewünschte Kette bräuchte — für das Machbarkeits-Urteil.
  const neededMin = chainCost(ordered.map((l) => [l]), origin, mode);

  return {
    stops,
    blobs: [],
    overflow,
    usedMin: used,
    neededMin,
    localTravelMin: localTravel,
    walkMin: 0,
    dwellMin: stops.reduce((sum, s) => sum + s.location.durationMin, 0),
    origin,
  };
}

export function dayFeasibility(
  all: ResolvedLocation[],
  variantId: VariantId,
  blockId: number,
  overnight: string | null,
  dateIso: string,
  window?: { start: number; end: number },
  manualOrder?: readonly string[],
  breaks?: readonly Break[],
): DayFeasibility {
  const segments = segmentsForDay(variantId, blockId);
  const transportMin = segments.reduce((s, seg) => s + (seg.durationMin ?? 0), 0);
  // An Mietwagentagen bewegt man sich anders als in der Stadt.
  const mode: TravelMode = segments.some((seg) => seg.mode === "car") ? "car" : "city";
  const { start, end } = window ?? { start: DAY_START, end: DAY_END };

  const goals = locationsForDay(all, blockId).filter(
    (l) => l.state !== "done" && l.state !== "skipped",
  );

  /**
   * Nur Pausen zählen, deren Ziel an diesem Tag auch wirklich ansteht. Hakt man
   * den Ort ab, überspringt ihn oder legt ihn auf einen anderen Tag, findet die
   * Pause nicht statt — sie darf dann auch kein Budget kosten. Sonst
   * verschwinden Minuten, ohne dass irgendwo eine Pause zu sehen ist.
   *
   * Bewusst nicht gefiltert wird der Fall, dass das Ziel zwar ansteht, aber in
   * den Überhang rutscht: Die Pause bleibt dann eingeplant. Das ist die
   * vorsichtige Richtung (Zeit wird reserviert statt verschenkt), und der Tag
   * ist in dem Fall ohnehin schon als „Zu viel für einen Tag" markiert. Es
   * sauber aufzulösen wäre ein Fixpunkt — Budget hängt an den Pausen, die
   * Pausen hängen an den eingeplanten Zielen.
   */
  const goalIds = new Set(goals.map((g) => g.id));
  const activeBreaks = (breaks ?? []).filter((b) => goalIds.has(b.afterId));

  // Eingetragene Pausen sind bewusst verplante Zeit — sie schmälern das Budget.
  const breakMin = activeBreaks.reduce((s, b) => s + b.min, 0);
  const availableMin = Math.max(0, end - start - transportMin - breakMin);

  // Bezugspunkt für den Sonnenstand: die Unterkunft des Tages, sonst Tokio.
  const sunAt = hub(overnight ?? "") ?? { lat: 35.68, lng: 139.69 };

  const packed = packDay(goals, {
    availableMin,
    windowStart: start,
    mode,
    // Startpunkt: die Unterkunft des Tages, sonst das erste Ziel.
    origin: hub(overnight ?? ""),
    // Ortsbezogen, damit „dann schon dunkel" dasselbe meint wie der
    // Sonnenbogen in der Tagesansicht.
    sunsetMin: sunTimes(dateIso, sunAt.lat, sunAt.lng).sunset,
    blockId,
    manualOrder,
    breaks: activeBreaks,
  });

  const ratio = availableMin === 0 ? Infinity : packed.neededMin / availableMin;

  return {
    ...packed,
    availableMin,
    transportMin,
    breakMin,
    verdict:
      ratio <= 0.6 ? "entspannt"
      : ratio <= 1 ? "machbar"
      : ratio <= 1.5 ? "sportlich"
      : "unrealistisch",
    windowStart: start,
    windowEnd: end,
    mode,
  };
}

export function formatClock(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  entspannt: "Entspannt",
  machbar: "Machbar",
  sportlich: "Sportlich",
  unrealistisch: "Zu viel für einen Tag",
};
