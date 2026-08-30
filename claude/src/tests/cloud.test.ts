import { describe, expect, it } from "vitest";
import { isTrivial } from "../lib/cloud";

/**
 * Der Trivial-Test schützt echte Arbeit: Ein „praktisch leerer" Fremdstand darf
 * beim ersten Abgleich niemals einen Stand mit Fortschritt/eigenen Orten/Tausch
 * überschreiben. Genau diese Erkennung wird hier festgenagelt.
 */
describe("Cloud-Sync: Erkennung leerer Fremdstände", () => {
  const emptyState = {
    version: 1,
    variantId: "variant-3",
    progress: {},
    bookings: {},
    reviewQueue: [],
    syncLog: [],
    arrivalTime: "17:30",
    droppedDay: {},
    dayTrade: {},
    listStatus: null,
    feedUrl: null,
    customLocations: [],
    dayOrder: {},
  };

  it("hält den Default- und Leerzustand für trivial", () => {
    expect(isTrivial(emptyState)).toBe(true);
    expect(isTrivial({})).toBe(true);
    expect(isTrivial(null)).toBe(true);
    // listStatus/arrivalTime allein sind keine echte Arbeit.
    expect(isTrivial({ ...emptyState, listStatus: { count: 140 }, arrivalTime: "18:00" }))
      .toBe(true);
  });

  it("erkennt echte Arbeit als NICHT trivial", () => {
    expect(isTrivial({ ...emptyState, progress: { "loc-125": { locationId: "loc-125", state: "done" } } }))
      .toBe(false);
    expect(isTrivial({ ...emptyState, customLocations: [{ id: "usr-1", name: "X" }] }))
      .toBe(false);
    expect(isTrivial({ ...emptyState, dayTrade: { "variant-3": { dropped: [12, 4], added: [101] } } }))
      .toBe(false);
    expect(isTrivial({ ...emptyState, bookings: { "ghibli-park": true } }))
      .toBe(false);
    expect(isTrivial({ ...emptyState, dayOrder: { "5": ["loc-125", "loc-128"] } }))
      .toBe(false);
    expect(isTrivial({ ...emptyState, reviewQueue: [{ id: "rev-1" }] }))
      .toBe(false);
  });
});
