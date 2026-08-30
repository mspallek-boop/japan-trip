import { describe, expect, it } from "vitest";
import { arrayMove, applyReorder, reorderFromNames } from "../lib/dayorder";
import { dayFeasibility } from "../lib/feasibility";
import { resolveLocations, locationsForDay } from "../lib/trip";
import { buildPlan } from "../lib/plan";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

describe("arrayMove", () => {
  it("verschiebt ein Element nach vorn und hinten", () => {
    expect(arrayMove(["a", "b", "c", "d"], 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(arrayMove(["a", "b", "c", "d"], 0, 3)).toEqual(["b", "c", "d", "a"]);
  });
  it("lässt eine Liste unverändert bei ungültigem Index", () => {
    expect(arrayMove(["a", "b"], 9, 0)).toEqual(["a", "b"]);
  });
});

describe("applyReorder", () => {
  it("bringt genannte Ziele in Reihenfolge an die Stelle des frühesten", () => {
    // [A,B,C,D], Vorschlag C vor A -> Block [C,A] beginnt bei A (Index 0)
    expect(applyReorder(["A", "B", "C", "D"], ["C", "A"])).toEqual(["C", "A", "B", "D"]);
  });
  it("hält andere Ziele in ihrer bisherigen Ordnung", () => {
    expect(applyReorder(["A", "B", "C", "D"], ["D", "B"])).toEqual(["A", "D", "B", "C"]);
  });
  it("ignoriert unbekannte IDs und Dubletten", () => {
    expect(applyReorder(["A", "B", "C"], ["X", "C", "C", "A"])).toEqual(["C", "A", "B"]);
  });
  it("gibt null zurück, wenn weniger als zwei Ziele betroffen sind", () => {
    expect(applyReorder(["A", "B", "C"], ["A"])).toBeNull();
    expect(applyReorder(["A", "B", "C"], ["Z"])).toBeNull();
  });
});

describe("reorderFromNames", () => {
  it("übersetzt Namen (case-insensitiv) in IDs und ordnet um", () => {
    const nameToId = new Map([["fushimi inari", "loc-125"], ["gion duck rice", "loc-132"]]);
    expect(
      reorderFromNames(["loc-132", "loc-125", "loc-076"], ["Fushimi Inari", "Gion Duck Rice"], nameToId),
    ).toEqual(["loc-125", "loc-132", "loc-076"]);
  });
});

describe("dayFeasibility mit Handreihenfolge", () => {
  it("hält sich exakt an die vorgegebene Reihenfolge", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const d = plan.days.find((x) => x.blockId === 4)!;
    const auto = dayFeasibility(all, "variant-3", 4, d.overnight, d.date);
    const ids = auto.stops.map((s) => s.location.id);
    // Umgedrehte Reihenfolge erzwingen.
    const reversed = [...ids].reverse();
    const manual = dayFeasibility(all, "variant-3", 4, d.overnight, d.date, undefined, reversed);
    const first = reversed.filter((id) => manual.stops.some((s) => s.location.id === id));
    expect(manual.stops.map((s) => s.location.id)).toEqual(first);
    expect(manual.blobs).toHaveLength(0);
  });

  it("verliert auch von Hand keinen Ort und vergibt aufsteigende Zeiten", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const d = plan.days.find((x) => x.blockId === 4)!;
    const goals = locationsForDay(all, 4);
    const order = goals.map((g) => g.id).reverse();
    const f = dayFeasibility(all, "variant-3", 4, d.overnight, d.date, undefined, order);
    expect(f.stops.length + f.overflow.length).toBe(goals.length);
    let last = -1;
    for (const s of f.stops) {
      expect(s.arrive).toBeGreaterThanOrEqual(last);
      last = s.depart;
    }
    expect(f.usedMin).toBeLessThanOrEqual(f.availableMin);
  });
});
