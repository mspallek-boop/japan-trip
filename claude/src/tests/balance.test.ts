import { describe, expect, it } from "vitest";
import { routeBalance, THIN_FILL } from "../lib/balance";
import { buildPlan, normalizeTrade, planFor, tradeOf } from "../lib/plan";
import { dayFeasibility } from "../lib/feasibility";
import { resolveLocations } from "../lib/trip";
import { EXTRA_BLOCKS, FLEX_CANDIDATES, TRIP_DATES } from "../data/itinerary";
import { windowFor } from "../lib/advice";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

describe("Tagestausch im Kalender", () => {
  it("hält immer genau 16 Reisetage, egal wie getauscht wird", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      const candidates = FLEX_CANDIDATES[variantId].map((c) => c.day);
      const extras = EXTRA_BLOCKS[variantId].map((e) => e.day);
      for (const a of candidates) {
        for (const b of candidates) {
          for (const e of extras) {
            const plan = buildPlan(variantId, { dropped: [a, b], added: [e] });
            expect(plan.days, `${variantId} ${a}+${b}/${e}`).toHaveLength(TRIP_DATES.length);
            plan.days.forEach((d, i) => expect(d.date).toBe(TRIP_DATES[i]));
            expect(plan.days.filter((d) => d.isDeparture)).toHaveLength(1);
            expect(plan.days[plan.days.length - 1].isDeparture).toBe(true);
          }
        }
      }
    }
  });

  it("bringt jeden ungültigen Tausch auf einen gültigen Stand zurück", () => {
    // Mehr Zusatztage als gestrichene Tage: der Überschuss fällt weg.
    const tooMany = normalizeTrade("variant-3", { dropped: [12], added: [101, 102] });
    expect(tooMany.added).toHaveLength(0);
    // Erfundene Nummern werden ignoriert, nicht übernommen.
    const bogus = normalizeTrade("variant-3", { dropped: [999], added: [777] });
    expect(bogus.dropped).toEqual([FLEX_CANDIDATES["variant-3"][0].day]);
    expect(bogus.added).toEqual([]);
    // Doppelnennungen zählen einmal.
    expect(normalizeTrade("variant-3", { dropped: [12, 12, 4], added: [101] }).dropped)
      .toEqual([12, 4]);
  });

  it("legt den Zusatztag neben seinen Anker und zählt die Nacht mit", () => {
    const plan = buildPlan("variant-3", { dropped: [12, 4], added: [101] });
    const extra = plan.days.find((d) => d.blockId === 101)!;
    expect(extra.isExtra).toBe(true);
    expect(extra.overnight).toBe("Tokio");
    expect(plan.days.filter((d) => d.overnight === "Tokio")).toHaveLength(4);
    expect(plan.days.filter((d) => d.overnight === "Nara")).toHaveLength(1);
    // Der Zusatztag steht direkt neben den anderen Tokio-Tagen, nicht irgendwo.
    const tokyo = plan.days.filter((d) => d.overnight === "Tokio").map((d) => d.nr);
    expect(Math.max(...tokyo) - Math.min(...tokyo)).toBe(tokyo.length - 1);
  });

  it("liest einen alten gespeicherten Zustand ohne dayTrade weiter", () => {
    const old = { ...base, droppedDay: { "variant-3": 9 as number } };
    expect(tradeOf(old)).toEqual({ dropped: [9], added: [] });
    expect(planFor(old).droppedDay).toBe(9);
  });
});

describe("Routenbilanz", () => {
  const balance = routeBalance(base);

  it("erkennt den zweiten Nara-Tag als den leersten streichbaren Tag", () => {
    const nara = balance.days.find((d) => d.blockId === 4)!;
    expect(nara.fill).toBeLessThan(THIN_FILL);
    expect(nara.oneBlobDay, "alle Nara-Ziele liegen fußläufig beieinander").toBe(true);
    expect(nara.droppable).not.toBeNull();
    expect(balance.thin.map((d) => d.blockId)).toContain(4);
  });

  it("erkennt Tokio als den Ort, an dem die Zeit fehlt", () => {
    const tokio = balance.places.find((p) => p.place === "Tokio")!;
    const nara = balance.places.find((p) => p.place === "Nara")!;
    expect(tokio.overflowCount).toBeGreaterThan(10);
    expect(nara.fill).toBeLessThan(tokio.fill);
    expect(nara.overflowCount).toBe(0);
  });

  it("schlägt genau den Tausch vor, der die Reise messbar verbessert", () => {
    expect(balance.trades.length).toBeGreaterThan(0);
    const best = balance.trades[0];
    expect(best.fitsAfter).toBeGreaterThan(best.fitsBefore);
    expect(best.drops.map((d) => d.blockId)).toContain(4);
    expect(best.addBlock).not.toBeNull();
  });

  it("bietet nie an, einen überfüllten Tag zu streichen", () => {
    for (const t of balance.trades) {
      for (const d of t.drops) expect(d.fill, d.label).toBeLessThanOrEqual(1);
    }
  });

  it("liefert für jeden Vorschlag einen Tausch, der real 16 Tage ergibt", () => {
    for (const t of balance.trades) {
      const plan = buildPlan(base.variantId, t.trade);
      expect(plan.days).toHaveLength(TRIP_DATES.length);
      for (const move of t.moves) {
        expect(plan.days.some((d) => d.blockId === move.blockId)).toBe(true);
      }
    }
  });

  it("hält Wort: die versprochene Verbesserung tritt nach dem Übernehmen ein", () => {
    const best = balance.trades[0];
    const after: UserState = {
      ...base,
      dayTrade: { "variant-3": best.trade },
      progress: Object.fromEntries(
        best.moves.flatMap((m) =>
          m.locationIds.map((id) => [
            id, { locationId: id, state: "planned" as const, lockedDay: m.blockId },
          ]),
        ),
      ),
    };
    const plan = buildPlan("variant-3", best.trade);
    const all = resolveLocations(after, plan);
    const fits = plan.days.reduce(
      (sum, d) =>
        sum +
        dayFeasibility(all, "variant-3", d.blockId, d.overnight, d.date, windowFor(d, after, "variant-3"))
          .stops.length,
      0,
    );
    expect(fits).toBe(best.fitsAfter);
  });

  it("ist still, wenn alles abgehakt ist", () => {
    const plan = buildPlan("variant-3", null);
    const all = resolveLocations(base, plan);
    const done = Object.fromEntries(
      all.map((l) => [l.id, { locationId: l.id, state: "done" as const }]),
    );
    expect(routeBalance({ ...base, progress: done }).trades).toHaveLength(0);
  });
});
