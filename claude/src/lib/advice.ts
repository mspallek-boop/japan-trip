/**
 * Erkennt Konflikte im Plan und schlägt konkrete Umbauten vor.
 *
 * Ein stiller Überhang reicht nicht: Wenn rund um den Fuji lauter Muss-Ziele
 * liegen und der Tag sie nicht trägt, muss die App das deutlich sagen UND einen
 * Ausweg anbieten. Jeder Vorschlag ist nachgerechnet, nicht geraten — bevor er
 * angezeigt wird, simuliert diese Datei den Plan mit der Änderung und prüft,
 * ob es dadurch wirklich besser wird.
 *
 * Angewendet wird nichts von selbst. Der Nutzer entscheidet.
 */

import type { VariantId } from "../data/itinerary";
import { buildPlan, tradeOf, type DayTrade, type EffectiveDay } from "./plan";
import { dayFeasibility, type DayFeasibility } from "./feasibility";
import { breaksFor, fitDay, orderFor, windowFor } from "./dayfit";
import { routeBalance, type TradeOption } from "./balance";
import { resolveLocations, type ResolvedLocation } from "./trip";
import type { UserState } from "./schema";

/** Ein Ort, der nirgends mehr in den Tag passt. */
interface Stranded {
  id: string;
  name: string;
  priority: ResolvedLocation["priority"];
  region: string;
}

export interface MoveAdvice {
  kind: "move";
  fromNr: number;
  toNr: number;
  toBlock: number;
  toTitle: string;
  locationIds: string[];
  names: string[];
  mustCount: number;
}

/**
 * Der Kalender selbst stimmt nicht: ein Tag steht fast leer, während anderswo
 * Ziele reihenweise liegen bleiben. Kommt aus `balance.ts` und ist dort
 * vollständig durchsimuliert.
 */
export interface TradeAdvice {
  kind: "trade";
  option: TradeOption;
}

export interface OverloadWarning {
  kind: "warning";
  nr: number;
  blockId: number;
  title: string;
  stranded: Stranded[];
  mustCount: number;
  /** Anteil der Ziele des Tages, die nicht hineinpassen */
  droppedShare: number;
  /** "must" = wichtige Ziele fallen weg, "bulk" = der Tag kippt insgesamt */
  severity: "must" | "bulk";
}

export type Advice = TradeAdvice | MoveAdvice | OverloadWarning;

/** Weitergereicht aus `dayfit`, damit bestehende Importeure gültig bleiben. */
export { windowFor } from "./dayfit";

interface DayReport {
  day: EffectiveDay;
  fit: DayFeasibility;
}

function analyse(app: UserState, variantId: VariantId, trade: DayTrade): DayReport[] {
  const plan = buildPlan(variantId, trade);
  const all = resolveLocations({ ...app, variantId }, plan);
  return plan.days.map((day) => ({
    day,
    fit: fitDay(all, app, variantId, day),
  }));
}


/** Freie Minuten eines Tages nach der aktuellen Planung. */
function slack(r: DayReport): number {
  return Math.max(0, r.fit.availableMin - r.fit.usedMin);
}

/**
 * Prüft durch echtes Nachrechnen, wie viele der übrigen Ziele ein anderer Tag
 * zusätzlich tragen würde. Es wird nichts geschätzt.
 */
function fitsOnDay(
  app: UserState,
  variantId: VariantId,
  trade: DayTrade,
  targetBlock: number,
  candidates: ResolvedLocation[],
): string[] {
  const accepted: string[] = [];

  for (const candidate of candidates) {
    const trial: UserState = {
      ...app,
      variantId,
      progress: {
        ...app.progress,
        ...Object.fromEntries(
          [...accepted, candidate.id].map((id) => [
            id,
            { ...(app.progress[id] ?? { locationId: id, state: "planned" as const }), lockedDay: targetBlock },
          ]),
        ),
      },
    };
    const plan = buildPlan(variantId, trade);
    const all = resolveLocations(trial, plan);
    const day = plan.days.find((d) => d.blockId === targetBlock);
    if (!day) break;
    const fit = dayFeasibility(
      all, variantId, targetBlock, day.overnight, day.date,
      windowFor(day, app, variantId),
      orderFor(app, variantId, targetBlock),
      breaksFor(app, variantId, targetBlock),
    );
    const placed = fit.stops.some((s) => s.location.id === candidate.id);
    const noneLost = fit.overflow.every((l) => !accepted.includes(l.id));
    if (placed && noneLost) accepted.push(candidate.id);
  }
  return accepted;
}

export function buildAdvice(app: UserState): Advice[] {
  const variantId = app.variantId;
  const trade = tradeOf(app, variantId);
  const reports = analyse(app, variantId, trade);
  const out: Advice[] = [];

  /* ---- 1) Stimmt die Aufteilung der Tage überhaupt? ---- */
  // Nur der stärkste Vorschlag. Zwei ähnliche Karten übereinander sind auf dem
  // Handy Lärm; alle Varianten stehen in der Tagesbilanz zur Auswahl.
  const [bestTrade] = routeBalance(app, variantId).trades;
  if (bestTrade) out.push({ kind: "trade", option: bestTrade });

  /* ---- 2) Überhang auf einen Tag mit Luft verschieben ---- */
  for (const r of reports) {
    if (r.fit.overflow.length === 0) continue;

    const movable = r.fit.overflow.filter((l) => l.lat !== null && !l.locked);
    if (movable.length === 0) continue;

    // Zielkandidaten: gleiche Region, echte freie Zeit, nicht der Tag selbst.
    const targets = reports
      .filter((t) => t.day.blockId !== r.day.blockId)
      // An- und Abflugtag haben nur scheinbar Luft: dort steht der Flug im Weg.
      .filter((t) => !t.day.isDeparture && t.day.nr !== 1)
      .filter((t) => t.day.region === r.day.region)
      .filter((t) => slack(t) >= 45)
      .sort((a, b) => slack(b) - slack(a));

    for (const target of targets) {
      const accepted = fitsOnDay(app, variantId, trade, target.day.blockId, movable);
      if (accepted.length === 0) continue;
      const names = accepted
        .map((id) => movable.find((m) => m.id === id)?.name ?? id)
        .slice(0, 6);
      out.push({
        kind: "move",
        fromNr: r.day.nr,
        toNr: target.day.nr,
        toBlock: target.day.blockId,
        toTitle: target.day.title,
        locationIds: accepted,
        names,
        mustCount: accepted.filter(
          (id) => movable.find((m) => m.id === id)?.priority === "must",
        ).length,
      });
      break;
    }
  }

  /* ---- 3) Was nirgends passt, wird ausdrücklich gemeldet ---- */
  const movedAway = new Set(
    out.flatMap((a) => (a.kind === "move" ? a.locationIds : [])),
  );
  for (const r of reports) {
    const rest = r.fit.overflow.filter((l) => !movedAway.has(l.id));
    const must = rest.filter((l) => l.priority === "must");
    const total = r.fit.stops.length + r.fit.overflow.length;
    const share = total === 0 ? 0 : rest.length / total;

    // Gewarnt wird, wenn Muss-Ziele wegfallen ODER wenn der Tag als Ganzes
    // kippt: mehr als die Hälfte übrig ist kein Tagesplan mehr.
    const severe = share > 0.5 && rest.length >= 4;
    if (must.length === 0 && !severe) continue;

    out.push({
      kind: "warning",
      nr: r.day.nr,
      blockId: r.day.blockId,
      title: r.day.title,
      stranded: rest.map((l) => ({
        id: l.id, name: l.name, priority: l.priority, region: l.region,
      })),
      mustCount: must.length,
      droppedShare: share,
      severity: must.length > 0 ? "must" : "bulk",
    });
  }

  // Kalenderfragen zuerst, dann Warnungen, dann Umbauten innerhalb eines Tages.
  const weight = { trade: 0, warning: 1, move: 2 } as const;
  return out.sort((a, b) => weight[a.kind] - weight[b.kind]);
}
