import { describe, expect, it } from "vitest";
import { resolveLocations, locationsForDay } from "../lib/trip";
import { dayFeasibility } from "../lib/feasibility";
import { buildPlan } from "../lib/plan";
import { suggestDay } from "../lib/suggest";
import { SEED_LOCATIONS } from "../data/locations";
import type { CustomLocation, UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

const extra: CustomLocation = {
  id: "usr-test1",
  name: "Neuer Ort aus der Liste",
  region: "Kyoto",
  category: "temple",
  lat: 34.9950,
  lng: 135.7855,
  durationMin: 45,
  priority: "must",
  day: 6,
  addedAt: "2026-08-27T12:00:00.000Z",
  source: "manual",
};

describe("Eigene Orte", () => {
  it("lässt die 138 Ausgangsorte unangetastet", () => {
    expect(SEED_LOCATIONS).toHaveLength(138);
    const withCustom = resolveLocations({ ...base, customLocations: [extra] });
    expect(withCustom).toHaveLength(139);
    expect(withCustom.filter((l) => l.id.startsWith("loc-"))).toHaveLength(138);
  });

  it("landet am zugewiesenen Tag und wird mitgerechnet", () => {
    const app = { ...base, customLocations: [extra] };
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(app, plan);
    expect(locationsForDay(all, 6).some((l) => l.id === extra.id)).toBe(true);

    const day = plan.days.find((d) => d.blockId === 6)!;
    const fit = dayFeasibility(all, "variant-3", 6, day.overnight, day.date);
    const inPlan = fit.stops.some((s) => s.location.id === extra.id);
    const inOverflow = fit.overflow.some((l) => l.id === extra.id);
    expect(inPlan || inOverflow, "muss in der Rechnung auftauchen").toBe(true);
  });

  it("wird als Muss-Ziel bevorzugt eingeplant", () => {
    const app = { ...base, customLocations: [extra] };
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(app, plan);
    const day = plan.days.find((d) => d.blockId === 6)!;
    const fit = dayFeasibility(all, "variant-3", 6, day.overnight, day.date);
    expect(fit.stops.some((s) => s.location.id === extra.id)).toBe(true);
  });

  it("erbt Fortschritt und Notizen wie jeder andere Ort", () => {
    const app: UserState = {
      ...base,
      customLocations: [extra],
      progress: { [extra.id]: { locationId: extra.id, state: "done", note: "war gut" } },
    };
    const l = resolveLocations(app).find((x) => x.id === extra.id)!;
    expect(l.state).toBe("done");
    expect(l.note).toBe("war gut");
  });

  it("gilt in beiden Varianten", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      const all = resolveLocations({ ...base, variantId, customLocations: [extra] });
      expect(all.find((l) => l.id === extra.id)!.day).toBe(6);
    }
  });

  it("bleibt ohne Koordinate sichtbar, aber unplanbar", () => {
    const vague = { ...extra, id: "usr-test2", lat: null, lng: null };
    const all = resolveLocations({ ...base, customLocations: [vague] });
    const l = all.find((x) => x.id === vague.id)!;
    expect(l.lat).toBeNull();
    expect(l.precision).toBeNull();
  });
});

/*
 * Ein Ort, der fußläufig neben einem bereits geplanten Ziel liegt, gehört auf
 * dessen Tag — auch wenn der Tag voll ist. Der Umweg ist null; ihn stattdessen
 * auf einen leereren Tag dreißig Kilometer weiter zu legen, kostet eine ganze
 * Anfahrt und war der Grund, warum die Vorschläge unbrauchbar wirkten.
 */
describe("Tagesvorschlag für neue Orte", () => {
  const app: UserState = {
    version: 1, variantId: "variant-3", progress: {}, bookings: {},
    reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
    listStatus: null, feedUrl: null, customLocations: [],
  };
  const all = resolveLocations(app, buildPlan("variant-3", null));

  it("legt einen fußläufigen Ort auf den Tag seines Nachbarn", () => {
    // 200 m neben Kasuga-Taisha (Nara, Baustein 4).
    const kasuga = all.find((l) => l.id === "loc-023")!;
    const s = suggestDay(
      { lat: kasuga.lat! + 0.0018, lng: kasuga.lng!, region: "Nara", durationMin: 30 },
      all, "variant-3",
    );
    expect(s.day).toBe(4);
    expect(s.confidence).toBe("hoch");
    expect(s.reasons.some((r) => r.includes("Fußläufig"))).toBe(true);
  });

  it("hält den Tag auch dann, wenn er schon überfüllt ist", () => {
    // Mitten in Shibuya, Baustein 15 — dort passt rechnerisch längst nicht alles.
    const shibuya = all.find((l) => l.id === "loc-020")!;
    const s = suggestDay(
      { lat: shibuya.lat! + 0.001, lng: shibuya.lng!, region: "Tokio", durationMin: 45 },
      all, "variant-3",
    );
    expect(s.day).toBe(15);
  });

  it("bleibt ohne Koordinate ehrlich ohne Vorschlag", () => {
    const s = suggestDay({ lat: null, lng: null }, all, "variant-3");
    expect(s.day).toBeNull();
    expect(s.confidence).toBe("niedrig");
  });
});
