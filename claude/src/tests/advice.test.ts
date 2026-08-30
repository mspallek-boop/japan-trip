import { describe, expect, it } from "vitest";
import { buildAdvice, windowFor } from "../lib/advice";
import { buildPlan } from "../lib/plan";
import { dayFeasibility } from "../lib/feasibility";
import { resolveLocations } from "../lib/trip";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

describe("Vorschläge und Warnungen", () => {
  it("meldet den überladenen Fuji-Tag, wenn der Puffer gestrichen ist", () => {
    const advice = buildAdvice({ ...base, droppedDay: { "variant-3": 12 } });
    const warnings = advice.filter((a) => a.kind === "warning");
    expect(warnings.length).toBeGreaterThan(0);
    // Gewarnt wird bei verlorenen Muss-Zielen ODER wenn der Tag als Ganzes kippt.
    expect(
      warnings.every(
        (w) => w.kind === "warning" && (w.mustCount > 0 || w.droppedShare > 0.5),
      ),
    ).toBe(true);
  });

  it("schlägt nur Tagestausche vor, die die Reise messbar verbessern", () => {
    const advice = buildAdvice({ ...base, droppedDay: { "variant-3": 12 } });
    const trades = advice.filter((a) => a.kind === "trade");
    expect(trades.length, "Nara ist deutlich zu leer, das muss auffallen").toBeGreaterThan(0);
    for (const t of trades) {
      if (t.kind !== "trade") continue;
      expect(t.option.fitsAfter).toBeGreaterThan(t.option.fitsBefore);
      expect(t.option.mustStrandedAfter).toBeLessThanOrEqual(t.option.mustStrandedBefore);
      // Ein Tag, der selbst überläuft, darf nie als Streichkandidat auftauchen.
      for (const d of t.option.drops) expect(d.fill).toBeLessThanOrEqual(1);
    }
  });

  it("verspricht beim Tausch nur Umzüge, die am Zieltag wirklich passen", () => {
    const advice = buildAdvice({ ...base, droppedDay: { "variant-3": 12 } });
    for (const a of advice) {
      if (a.kind !== "trade") continue;
      for (const move of a.option.moves) {
        const plan = buildPlan("variant-3", a.option.trade);
        const day = plan.days.find((d) => d.blockId === move.blockId);
        expect(day, `Zieltag ${move.blockId} muss im Plan existieren`).toBeDefined();
        const applied: UserState = {
          ...base,
          dayTrade: { "variant-3": a.option.trade },
          progress: Object.fromEntries(
            move.locationIds.map((id) => [
              id, { locationId: id, state: "planned" as const, lockedDay: move.blockId },
            ]),
          ),
        };
        const fit = dayFeasibility(
          resolveLocations(applied, plan), "variant-3", move.blockId,
          day!.overnight, day!.date, windowFor(day!, applied, "variant-3"),
        );
        for (const id of move.locationIds) {
          expect(fit.stops.some((st) => st.location.id === id), `${id} muss am Zusatztag passen`).toBe(true);
        }
      }
    }
  });

  it("schlägt nur Verschiebungen vor, die nachgerechnet auch passen", () => {
    const app = { ...base, droppedDay: { "variant-3": 12 } };
    for (const a of buildAdvice(app)) {
      if (a.kind !== "move") continue;
      // Vorschlag anwenden und prüfen, dass die Orte am Zieltag wirklich landen
      const applied: UserState = {
        ...app,
        progress: {
          ...app.progress,
          ...Object.fromEntries(
            a.locationIds.map((id) => [
              id, { locationId: id, state: "planned" as const, lockedDay: a.toBlock },
            ]),
          ),
        },
      };
      const plan = buildPlan("variant-3", 12);
      const all = resolveLocations(applied, plan);
      const day = plan.days.find((d) => d.blockId === a.toBlock)!;
      const fit = dayFeasibility(all, "variant-3", a.toBlock, day.overnight, day.date);
      for (const id of a.locationIds) {
        expect(fit.stops.some((s) => s.location.id === id), `${id} sollte an Tag ${a.toNr} passen`).toBe(true);
      }
    }
  });

  it("verschiebt niemals manuell festgelegte Orte", () => {
    const locked = "loc-108";
    const app: UserState = {
      ...base,
      droppedDay: { "variant-3": 12 },
      progress: { [locked]: { locationId: locked, state: "planned", lockedDay: 11 } },
    };
    for (const a of buildAdvice(app)) {
      if (a.kind === "move") expect(a.locationIds).not.toContain(locked);
    }
  });

  it("warnt beim Fuji-Tag auch dann, wenn die Ziele nicht als Muss markiert sind", () => {
    const advice = buildAdvice({ ...base, droppedDay: { "variant-3": 12 } });
    const fuji = advice.find(
      (a) => a.kind === "warning" && a.title.includes("Fuji"),
    );
    expect(fuji, "Der überladene Fuji-Tag muss gemeldet werden").toBeDefined();
    if (fuji?.kind === "warning") {
      expect(fuji.droppedShare).toBeGreaterThan(0.5);
      expect(fuji.stranded.length).toBeGreaterThan(10);
    }
  });

  it("schlägt niemals den Abflugtag als Ausweichtag vor", () => {
    for (const dropped of [12, 9, 2]) {
      const plan = buildPlan("variant-3", dropped);
      const departure = plan.days[plan.days.length - 1];
      for (const a of buildAdvice({ ...base, droppedDay: { "variant-3": dropped } })) {
        if (a.kind === "move") {
          expect(a.toBlock, "Abflugtag ist tabu").not.toBe(departure.blockId);
        }
      }
    }
  });

  it("gibt dem Abflugtag nur ein Fenster bis zum Flughafen", () => {
    const plan = buildPlan("variant-3", null);
    const dep = plan.days[plan.days.length - 1];
    const all = resolveLocations(base, plan);
    const fit = dayFeasibility(
      all, "variant-3", dep.blockId, dep.overnight, dep.date, windowFor(dep, base, "variant-3"),
    );
    expect(fit.windowEnd).toBeLessThanOrEqual(12 * 60);
  });

  it("ist still, wenn der Plan aufgeht", () => {
    // Alles abhaken: dann gibt es keinen Überhang und nichts zu warnen
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const done = Object.fromEntries(
      all.map((l) => [l.id, { locationId: l.id, state: "done" as const }]),
    );
    expect(buildAdvice({ ...base, progress: done })).toHaveLength(0);
  });
});
