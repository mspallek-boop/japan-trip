import { describe, expect, it } from "vitest";
import { clusterByWalk, spanKm, walkMinutes, walkPath, WALK_LINK_KM } from "../lib/cluster";
import { dayFeasibility } from "../lib/feasibility";
import { buildPlan } from "../lib/plan";
import { locationsForDay, resolveLocations } from "../lib/trip";
import { haversineKm } from "../lib/geo";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

const p = (lat: number, lng: number) => ({ lat, lng });

describe("Fußläufige Ortsgruppen", () => {
  it("fasst zusammen, was nebeneinander liegt, und trennt was weit weg ist", () => {
    // Drei Punkte in Gion, einer in Arashiyama.
    const groups = clusterByWalk([
      p(34.9986, 135.7801), p(34.9990, 135.7810), p(34.9979, 135.7795),
      p(35.0094, 135.6669),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.length).sort()).toEqual([1, 3]);
  });

  it("zieht keine Kette quer durch die Stadt", () => {
    // Perlenschnur mit je 500 m Abstand: einzeln verkettbar, zusammen zu weit.
    const chain = Array.from({ length: 8 }, (_, i) => p(35 + i * 0.0045, 139));
    for (const g of clusterByWalk(chain)) {
      expect(spanKm(g)).toBeLessThanOrEqual(2.2);
    }
  });

  it("hält jede Verbindung innerhalb der Gehschwelle", () => {
    const pts = [p(35.0, 139.0), p(35.001, 139.001), p(35.02, 139.02)];
    for (const g of clusterByWalk(pts)) {
      for (const a of g) {
        const nearest = Math.min(
          ...g.filter((b) => b !== a).map((b) => haversineKm(a.lat, a.lng, b.lat, b.lng)),
          Infinity,
        );
        if (g.length > 1) expect(nearest).toBeLessThanOrEqual(WALK_LINK_KM);
      }
    }
  });

  it("läuft die Gruppe in nachvollziehbarer Reihenfolge ab", () => {
    const path = walkPath([p(35.002, 139), p(35.0, 139), p(35.001, 139)], p(34.999, 139));
    // Vom Startpunkt aus ist der südlichste Punkt der erste.
    expect(path.order[0].lat).toBeCloseTo(35.0, 5);
    expect(path.order[2].lat).toBeCloseTo(35.002, 5);
    expect(path.walkMin).toBe(walkMinutes(path.distanceKm));
    expect(path.entry.lat).toBeCloseTo(35.0, 5);
    expect(path.exit.lat).toBeCloseTo(35.002, 5);
  });

  it("kommt mit einer leeren und einer einelementigen Gruppe klar", () => {
    expect(walkPath([], null).order).toHaveLength(0);
    const one = walkPath([p(35, 139)], null);
    expect(one.walkMin).toBe(0);
    expect(one.entry).toEqual(one.exit);
  });
});

describe("Blobs im Tagesplan", () => {
  function day(blockId: number) {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const d = plan.days.find((x) => x.blockId === blockId)!;
    return { all, fit: dayFeasibility(all, "variant-3", blockId, d.overnight, d.date) };
  }

  it("erkennt den Nara-Tag als einen einzigen Spaziergang", () => {
    const { fit } = day(4);
    expect(fit.blobs).toHaveLength(1);
    expect(fit.blobs[0].memberIds.length).toBe(fit.stops.length);
    expect(fit.blobs[0].spanKm).toBeLessThan(2);
    // Sieben Ziele in einem Viertel füllen keinen Tag.
    expect(fit.usedMin).toBeLessThan(fit.availableMin * 0.6);
  });

  it("zählt jeden Halt genau einem Blob oder gar keinem zu", () => {
    for (const blockId of [2, 4, 6, 15, 16]) {
      const { fit } = day(blockId);
      const inBlobs = fit.blobs.flatMap((b) => b.memberIds);
      expect(new Set(inBlobs).size, `Block ${blockId}`).toBe(inBlobs.length);
      for (const s of fit.stops) {
        const owner = fit.blobs.filter((b) => b.memberIds.includes(s.location.id));
        expect(owner.length, `${s.location.id}`).toBeLessThanOrEqual(1);
        expect(s.blobId ?? null).toBe(owner[0]?.id ?? null);
      }
    }
  });

  it("hält Blob-Grenzen und Uhrzeiten deckungsgleich", () => {
    for (const blockId of [2, 6, 15, 16]) {
      const { fit } = day(blockId);
      for (const b of fit.blobs) {
        expect(b.toIndex).toBeGreaterThan(b.fromIndex);
        expect(fit.stops[b.toIndex].depart).toBe(b.depart);
        expect(fit.stops[b.fromIndex].arrive).toBe(b.arrive);
        expect(b.dwellMin).toBe(
          fit.stops.slice(b.fromIndex, b.toIndex + 1)
            .reduce((s, x) => s + x.location.durationMin, 0),
        );
      }
    }
  });

  it("reißt eine Gruppe nur auseinander, wenn die Zeit wirklich nicht reicht", () => {
    // Tokio Ost ist hoffnungslos überfüllt, dort MUSS gekürzt werden.
    const { fit } = day(16);
    expect(fit.overflow.length).toBeGreaterThan(0);
    // Gekürzt wird von unten: was bleibt, ist nie unwichtiger als was geht.
    const order = { must: 0, high: 1, normal: 2, optional: 3 } as const;
    for (const b of fit.blobs) {
      const kept = fit.stops.slice(b.fromIndex, b.toIndex + 1).map((s) => s.location);
      const worstKept = Math.max(...kept.map((l) => order[l.priority]));
      const nearbyDropped = fit.overflow.filter((l) =>
        l.lat !== null && kept.some((k) => haversineKm(k.lat!, k.lng!, l.lat!, l.lng!) <= 0.6),
      );
      for (const d of nearbyDropped) {
        expect(order[d.priority], `${d.name} ist wichtiger als ein eingeplantes Ziel`)
          .toBeGreaterThanOrEqual(worstKept);
      }
    }
  });

  it("verliert durch die Gruppierung keinen einzigen Ort", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    for (const d of plan.days) {
      const fit = dayFeasibility(all, "variant-3", d.blockId, d.overnight, d.date);
      expect(fit.stops.length + fit.overflow.length, `Tag ${d.nr}`)
        .toBe(locationsForDay(all, d.blockId).length);
    }
  });

  it("rechnet innerhalb einer Gruppe nur Fußweg, keine Anfahrt", () => {
    const { fit } = day(4);
    const b = fit.blobs[0];
    const inside = fit.stops.slice(b.fromIndex + 1, b.toIndex + 1);
    // Eine Nahverkehrsetappe kostet mindestens 10 Minuten Grundzeit; hier nicht.
    for (const s of inside) expect(s.travelMin).toBeLessThan(10);
    expect(fit.walkMin).toBeGreaterThan(0);
  });
});
