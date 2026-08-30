/**
 * Die laufende Bilanz der ganzen Reise: Wo ist zu viel Zeit, wo zu wenig?
 *
 * `feasibility.ts` rechnet einen Tag. `advice.ts` schiebt Orte zwischen Tagen.
 * Diese Datei stellt die Frage darüber: **Stimmt die Aufteilung der Tage
 * überhaupt?** Zwei Nächte in Nara für sieben Ziele, die zusammen 1,2 km
 * auseinanderliegen und keine vier Stunden füllen — während in Tokio 33 Ziele
 * nicht in den Plan passen: das ist kein Tagesproblem, das ist ein Kalender-
 * problem, und keine Umsortierung innerhalb eines Tages löst es.
 *
 * Alles hier ist nachgerechnet, nicht geschätzt: Jeder Tauschvorschlag wird
 * einmal komplett durchsimuliert und nur gezeigt, wenn er die Reise messbar
 * verbessert. Angewendet wird nichts von selbst.
 */

import { extraBlock, type ExtraBlock, type FlexCandidate, type VariantId } from "../data/itinerary";
import { buildPlan, candidateFor, tradeOf, type DayTrade, type EffectiveDay, type EffectivePlan } from "./plan";
import { packDay, type Verdict } from "./feasibility";
import { fitDay, windowFor } from "./dayfit";
import { locationsForDay, resolveLocations, segmentsForDay, type ResolvedLocation } from "./trip";
import { sunTimes } from "./sun";
import { hub } from "../data/hubs";
import { spanKm } from "./cluster";
import type { UserState } from "./schema";

/** Ein Tag als Zahl: wie voll, wie weit, wie viel bleibt liegen. */
export interface DayLoad {
  nr: number;
  blockId: number;
  title: string;
  region: string;
  overnight: string | null;
  isExtra: boolean;
  availableMin: number;
  /** was alle Ziele des Tages zusammen bräuchten */
  neededMin: number;
  usedMin: number;
  fitCount: number;
  totalCount: number;
  overflowCount: number;
  mustOverflow: number;
  /** neededMin / availableMin — über 1 heißt: passt nicht */
  fill: number;
  blobCount: number;
  /** der ganze Tag ist ein einziger Spaziergang */
  oneBlobDay: boolean;
  /** größter Abstand zweier Ziele des Tages in km */
  spreadKm: number;
  verdict: Verdict;
  /** darf dieser Baustein gestrichen werden? */
  droppable: FlexCandidate | null;
}

/** Ein Übernachtungsort über alle seine Nächte gerechnet. */
export interface PlaceLoad {
  place: string;
  nights: number;
  blockIds: number[];
  contentMin: number;
  availableMin: number;
  fill: number;
  overflowCount: number;
  mustOverflow: number;
}

/** Ein Baustein, der bei diesem Tausch zusätzlich wegfällt. */
export interface TradeDrop {
  blockId: number;
  label: string;
  title: string;
  place: string | null;
  /** Auslastung dieses Tages im aktuellen Plan, 0..1 */
  fill: number;
  consequence: string;
}

/** Ein durchgerechneter Tagestausch. */
export interface TradeOption {
  /** was gegenüber dem aktuellen Stand zusätzlich gestrichen wird */
  drops: TradeDrop[];
  /** Zusatzbaustein, der den gewonnenen Tag aufnimmt. `null` = nur streichen. */
  addBlock: number | null;
  addLabel: string | null;
  addGain: string | null;
  addPlace: string | null;
  fitsBefore: number;
  fitsAfter: number;
  mustStrandedBefore: number;
  mustStrandedAfter: number;
  /** je größer, desto klarer der Gewinn */
  score: number;
  /** Der komplette Tausch, so wie er gespeichert wird. */
  trade: DayTrade;
  /** Orte, die beim Übernehmen auf den Zusatztag wandern. */
  moves: Array<{ blockId: number; locationIds: string[] }>;
}

export interface RouteBalance {
  days: DayLoad[];
  places: PlaceLoad[];
  /** Tage, die ihr Zeitfenster kaum füllen */
  thin: DayLoad[];
  /** Tage, an denen deutlich mehr liegen bleibt als mitkommt */
  crowded: DayLoad[];
  /** Vorschläge, absteigend nach Gewinn. Leer heißt: der Kalender passt. */
  trades: TradeOption[];
  fits: number;
  stranded: number;
  mustStranded: number;
}

/** Ein Tag gilt als dünn, wenn er weniger als so viel seines Fensters füllt. */
export const THIN_FILL = 0.55;

export const windowForDay = (day: EffectiveDay, app: UserState, variantId: VariantId) =>
  windowFor(day, app, variantId);

/** Ergebnis einer kompletten Durchrechnung eines Plans. */
interface Simulation {
  days: DayLoad[];
  fits: number;
  stranded: number;
  mustStranded: number;
  /** Was ein Zusatztag aufnehmen würde — die Grundlage für "Übernehmen". */
  extraFills: Array<{ blockId: number; locationIds: string[] }>;
}

/** Rechnet einen kompletten Plan durch und liefert die Last je Tag. */
function loadsFor(app: UserState, variantId: VariantId, plan: EffectivePlan): DayLoad[] {
  const all = resolveLocations({ ...app, variantId }, plan);
  return plan.days.map((day) => {
    const fit = fitDay(all, app, variantId, day);
    const placed = [...fit.stops.map((s) => s.location), ...fit.overflow].filter(
      (l): l is typeof l & { lat: number; lng: number } => l.lat !== null && l.lng !== null,
    );
    const totalCount = fit.stops.length + fit.overflow.length;
    return {
      nr: day.nr,
      blockId: day.blockId,
      title: day.title,
      region: day.region,
      overnight: day.overnight,
      isExtra: day.isExtra,
      availableMin: fit.availableMin,
      neededMin: fit.neededMin,
      usedMin: fit.usedMin,
      fitCount: fit.stops.length,
      totalCount,
      overflowCount: fit.overflow.length,
      mustOverflow: fit.overflow.filter((l) => l.priority === "must").length,
      fill: fit.availableMin === 0 ? (fit.neededMin > 0 ? Infinity : 0) : fit.neededMin / fit.availableMin,
      blobCount: fit.blobs.length,
      oneBlobDay: fit.blobs.length === 1 && fit.blobs[0].memberIds.length === totalCount && totalCount > 2,
      spreadKm: placed.length > 1 ? spanKm(placed) : 0,
      verdict: fit.verdict,
      droppable: candidateFor(variantId, day.blockId),
    };
  });
}

function summarize(days: DayLoad[]) {
  return {
    fits: days.reduce((s, d) => s + d.fitCount, 0),
    stranded: days.reduce((s, d) => s + d.overflowCount, 0),
    mustStranded: days.reduce((s, d) => s + d.mustOverflow, 0),
  };
}

/**
 * Ein Zusatztag startet leer. Sein Wert ist genau das, was er dem Nachbartag
 * abnimmt — deshalb wird hier gerechnet, wie viel von dessen Überhang wirklich
 * hineinpasst. Dieselben IDs wandern beim Übernehmen auf den neuen Tag, der
 * Vorschlag verspricht also nichts, was er nicht auch einlöst.
 */
function fillExtras(
  app: UserState, variantId: VariantId, plan: EffectivePlan, days: DayLoad[],
): Simulation {
  const all = resolveLocations({ ...app, variantId }, plan);
  const extraFills: Simulation["extraFills"] = [];
  const byBlock = new Map(days.map((d) => [d.blockId, { ...d }]));

  for (const day of plan.days.filter((d) => d.isExtra)) {
    const target = byBlock.get(day.blockId)!;
    // Nur solange der Zusatztag leer ist, ist er eine Vorhersage. Sobald echte
    // Ziele darauf liegen, zählt die normale Tagesrechnung — sonst würde diese
    // Schätzung die bereits verschobenen Orte überschreiben und sie doppelt
    // oder gar nicht zählen.
    if (target.totalCount > 0) continue;
    const donors = plan.days.filter(
      (d) => d.blockId !== day.blockId && d.overnight === day.overnight,
    );

    // Der Pool: was an den Nachbartagen liegen bleibt und nicht festgetackert ist.
    const pool: ResolvedLocation[] = [];
    for (const donor of donors) {
      const fit = fitDay(all, app, variantId, donor);
      pool.push(...fit.overflow.filter((l) => l.lat !== null && !l.locked));
    }
    if (pool.length === 0) continue;

    const segs = segmentsForDay(variantId, day.blockId);
    const transportMin = segs.reduce((sum, seg) => sum + (seg.durationMin ?? 0), 0);
    const w = windowForDay(day, app, variantId);
    const packed = packDay(pool, {
      availableMin: Math.max(0, w.end - w.start - transportMin),
      windowStart: w.start,
      mode: segs.some((seg) => seg.mode === "car") ? "car" : "city",
      origin: hub(day.overnight ?? ""),
      sunsetMin: sunTimes(day.date, hub(day.overnight ?? "")?.lat ?? 35.68,
                           hub(day.overnight ?? "")?.lng ?? 139.69).sunset,
      blockId: day.blockId,
    });
    const moved = packed.stops.map((st) => st.location.id);
    if (moved.length === 0) continue;

    extraFills.push({ blockId: day.blockId, locationIds: moved });

    target.fitCount = packed.stops.length;
    target.totalCount = pool.length;
    target.overflowCount = pool.length - packed.stops.length;
    target.neededMin = packed.neededMin;
    target.usedMin = packed.usedMin;
    target.fill = target.availableMin === 0 ? 0 : packed.neededMin / target.availableMin;
    target.blobCount = packed.blobs.length;

    // Was umzieht, zählt am Herkunftstag nicht mehr als Überhang.
    const movedSet = new Set(moved);
    for (const donor of donors) {
      const d = byBlock.get(donor.blockId);
      if (!d) continue;
      const gone = locationsForDay(all, donor.blockId).filter((l) => movedSet.has(l.id));
      d.overflowCount = Math.max(0, d.overflowCount - gone.length);
      d.mustOverflow = Math.max(0, d.mustOverflow - gone.filter((l) => l.priority === "must").length);
    }
  }

  const merged = plan.days.map((d) => byBlock.get(d.blockId)!);
  return { days: merged, ...summarize(merged), extraFills };
}

function placeLoads(days: DayLoad[]): PlaceLoad[] {
  const out: PlaceLoad[] = [];
  for (const d of days) {
    if (!d.overnight) continue;
    let entry = out.find((p) => p.place === d.overnight);
    if (!entry) {
      entry = {
        place: d.overnight, nights: 0, blockIds: [],
        contentMin: 0, availableMin: 0, fill: 0, overflowCount: 0, mustOverflow: 0,
      };
      out.push(entry);
    }
    entry.nights++;
    entry.blockIds.push(d.blockId);
    entry.contentMin += Math.min(d.neededMin, d.availableMin * 4);
    entry.availableMin += d.availableMin;
    entry.overflowCount += d.overflowCount;
    entry.mustOverflow += d.mustOverflow;
  }
  for (const p of out) {
    p.fill = p.availableMin === 0 ? 0 : p.contentMin / p.availableMin;
  }
  return out;
}

/**
 * Eine Reise ist besser, wenn mehr Ziele wirklich stattfinden und weniger
 * Muss-Ziele auf der Strecke bleiben. Muss-Ziele wiegen schwerer, sonst würde
 * ein Tausch belohnt, der zehn Fotospots rettet und einen Tempel opfert.
 */
function scoreOf(s: { fits: number; mustStranded: number }): number {
  return s.fits - s.mustStranded * 6;
}

function trialTrades(variantId: VariantId, current: DayTrade): DayTrade[] {
  const out: DayTrade[] = [];
  const candidates = candidatesOf(variantId);
  const extras = extrasOf(variantId);

  // a) andere Einzelstreichung
  for (const c of candidates) {
    if (current.dropped.length === 1 && current.dropped[0] === c.day) continue;
    out.push({ dropped: [c.day], added: [] });
  }
  // b) zwei streichen, dafür einen Zusatztag gewinnen
  for (const c of candidates) {
    for (const second of candidates) {
      if (second.day === c.day) continue;
      for (const e of extras) {
        out.push({ dropped: [c.day, second.day], added: [e.day] });
      }
    }
  }
  // Doppelte Kombinationen entfernen (Reihenfolge der Streichungen ist egal).
  const seen = new Set<string>();
  return out.filter((t) => {
    const key = `${[...t.dropped].sort().join(",")}|${[...t.added].sort().join(",")}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function candidatesOf(variantId: VariantId): FlexCandidate[] {
  return buildPlan(variantId, null).candidates;
}

function extrasOf(variantId: VariantId): ExtraBlock[] {
  return buildPlan(variantId, null).extras;
}

function simulate(app: UserState, variantId: VariantId, trade: DayTrade): Simulation & { plan: EffectivePlan } {
  const plan = buildPlan(variantId, trade);
  const days = loadsFor(app, variantId, plan);
  return { plan, ...fillExtras(app, variantId, plan, days) };
}

export function routeBalance(app: UserState, variantId: VariantId = app.variantId): RouteBalance {
  const current = tradeOf(app, variantId);
  const base = simulate(app, variantId, current);
  const { plan, days } = base;
  const baseScore = scoreOf(base);

  const thin = days
    .filter((d) => !d.isExtra && d.totalCount > 0 && d.fill < THIN_FILL && d.overflowCount === 0)
    .sort((a, b) => a.fill - b.fill);
  const crowded = days
    .filter((d) => d.overflowCount >= 3)
    .sort((a, b) => b.overflowCount - a.overflowCount);

  const trades: TradeOption[] = [];
  for (const trial of trialTrades(variantId, current)) {
    const s = simulate(app, variantId, trial);
    if (s.plan.days.length !== plan.days.length) continue;
    const score = scoreOf(s) - baseScore;
    if (score <= 0) continue;

    // Die Tage, die gegenüber dem aktuellen Stand zusätzlich wegfallen.
    const drops: TradeDrop[] = trial.dropped
      .filter((d) => !current.dropped.includes(d))
      .map((blockId) => {
        const load = days.find((d) => d.blockId === blockId);
        const candidate = candidateFor(variantId, blockId)!;
        return {
          blockId,
          label: candidate.label,
          title: load?.title ?? candidate.label,
          place: load?.overnight ?? null,
          fill: load?.fill ?? 0,
          consequence: candidate.consequence,
        };
      });
    if (drops.length === 0) continue;
    // Einen Tag zu streichen, der selbst überläuft, ist kein Zeitgewinn,
    // sondern Löschen. Solche Tauschvorschläge kommen gar nicht erst auf.
    if (drops.some((d) => d.fill > 1)) continue;
    if (drops.some((d) => (days.find((x) => x.blockId === d.blockId)?.overflowCount ?? 0) > 0)) continue;

    const added = trial.added[0] ?? null;
    const extra = added !== null ? extraBlock(variantId, added) : null;

    trades.push({
      drops,
      addBlock: added,
      addLabel: extra?.label ?? null,
      addGain: extra?.gain ?? null,
      addPlace: extra?.overnight ?? null,
      fitsBefore: base.fits,
      fitsAfter: s.fits,
      mustStrandedBefore: base.mustStranded,
      mustStrandedAfter: s.mustStranded,
      // Bei gleichem Gewinn gewinnt der Tausch, der den leersten Tag opfert.
      score: score - drops.reduce((sum, d) => sum + d.fill, 0),
      trade: trial,
      moves: s.extraFills,
    });
  }

  trades.sort((a, b) => b.score - a.score);

  return {
    days,
    places: placeLoads(days),
    thin,
    crowded,
    // Nur die stärksten Vorschläge; eine lange Liste ist auf dem Handy unbrauchbar.
    trades: trades.slice(0, 3),
    fits: base.fits,
    stranded: base.stranded,
    mustStranded: base.mustStranded,
  };
}
