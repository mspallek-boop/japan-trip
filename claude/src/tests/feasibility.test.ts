import { describe, expect, it } from "vitest";
import { dayFeasibility, DAY_END, DAY_START } from "../lib/feasibility";
import { resolveLocations, locationsForDay } from "../lib/trip";
import { buildPlan } from "../lib/plan";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

function analyse(variantId: UserState["variantId"], blockId: number) {
  const plan = buildPlan(variantId, null);
  const all = resolveLocations({ ...base, variantId }, plan);
  const day = plan.days.find((d) => d.blockId === blockId)!;
  return {
    all,
    day,
    f: dayFeasibility(all, variantId, blockId, day.overnight, day.date),
  };
}

describe("Tagesmachbarkeit", () => {
  it("plant nie mehr ein, als in das Tagesfenster passt", () => {
    const plan = buildPlan("variant-3", null);
    for (const d of plan.days) {
      const all = resolveLocations(base, plan);
      const f = dayFeasibility(all, "variant-3", d.blockId, d.overnight, d.date);
      expect(f.usedMin, `Tag ${d.nr}`).toBeLessThanOrEqual(f.availableMin);
      const last = f.stops[f.stops.length - 1];
      if (last) expect(last.depart, `Tag ${d.nr} Ende`).toBeLessThanOrEqual(DAY_END);
    }
  });

  it("verliert keinen einzigen Ort: eingeplant plus Überhang ist alles", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    for (const d of plan.days) {
      const goals = locationsForDay(all, d.blockId);
      const f = dayFeasibility(all, "variant-3", d.blockId, d.overnight, d.date);
      expect(f.stops.length + f.overflow.length, `Tag ${d.nr}`).toBe(goals.length);
    }
  });

  it("erkennt einen überladenen Tag als solchen", () => {
    // Tokio Ost trägt die meisten Listenorte
    const { f } = analyse("variant-3", 16);
    expect(f.overflow.length).toBeGreaterThan(0);
    expect(["sportlich", "unrealistisch"]).toContain(f.verdict);
    expect(f.neededMin).toBeGreaterThan(f.availableMin);
  });

  it("bevorzugt Muss-Ziele, wenn nicht alles passt", () => {
    const { f } = analyse("variant-3", 16);
    const plannedMust = f.stops.filter((s) => s.location.priority === "must").length;
    const overflowMust = f.overflow.filter((l) => l.priority === "must").length;
    expect(plannedMust).toBeGreaterThan(0);
    expect(overflowMust).toBeLessThanOrEqual(plannedMust);
  });

  it("vergibt aufsteigende, plausible Uhrzeiten", () => {
    const { f } = analyse("variant-3", 4);
    expect(f.stops.length).toBeGreaterThan(1);
    let last = DAY_START - 1;
    for (const s of f.stops) {
      expect(s.arrive).toBeGreaterThanOrEqual(last);
      expect(s.depart).toBeGreaterThanOrEqual(s.arrive);
      last = s.depart;
    }
  });

  it("zieht die Transportzeit vom verfügbaren Fenster ab", () => {
    const { f } = analyse("variant-3", 7); // Kyoto -> Ine -> Kinosaki, langer Fahrtag
    expect(f.transportMin).toBeGreaterThan(0);
    expect(f.availableMin).toBe(Math.max(0, DAY_END - DAY_START - f.transportMin));
  });

  it("schiebt Orte ohne Koordinate in den Überhang statt sie zu raten", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const d = plan.days.find((x) => x.blockId === 16)!;
    const f = dayFeasibility(all, "variant-3", 16, d.overnight, d.date);
    const withoutCoords = f.overflow.filter((l) => l.lat === null);
    expect(withoutCoords.length).toBeGreaterThan(0);
    expect(f.stops.every((s) => s.location.lat !== null)).toBe(true);
  });

  it("lässt erledigte und übersprungene Ziele aus der Rechnung", () => {
    const plan = buildPlan("variant-3", null);
    const d = plan.days.find((x) => x.blockId === 4)!;
    const before = dayFeasibility(resolveLocations(base, plan), "variant-3", 4, d.overnight, d.date);
    const target = before.stops[0].location.id;
    const after = dayFeasibility(
      resolveLocations({ ...base, progress: { [target]: { locationId: target, state: "done" } } }, plan),
      "variant-3", 4, d.overnight, d.date,
    );
    expect(after.stops.some((s) => s.location.id === target)).toBe(false);
  });
});
