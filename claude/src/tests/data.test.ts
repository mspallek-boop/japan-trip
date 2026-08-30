import { describe, expect, it } from "vitest";
import { SEED_LOCATIONS } from "../data/locations";
import { seedLocationSchema, transportSegmentSchema, dayPlanSchema } from "../lib/schema";
import { FLEX_CANDIDATES, FLIGHTS, TRIP_DATES, VARIANTS } from "../data/itinerary";
import { buildPlan } from "../lib/plan";
import { FOOD_PLANS, FOOD_SPOTS } from "../data/food";
import { foodPlanForDay } from "../lib/food";

describe("Seed-Integrität", () => {
  it("enthält exakt 138 Orte", () => {
    expect(SEED_LOCATIONS).toHaveLength(138);
  });

  it("hat eindeutige, lückenlose IDs in Quellreihenfolge", () => {
    const ids = SEED_LOCATIONS.map((l) => l.id);
    expect(new Set(ids).size).toBe(138);
    SEED_LOCATIONS.forEach((l, i) => {
      expect(l.id).toBe(`loc-${String(i + 1).padStart(3, "0")}`);
      expect(l.order).toBe(i + 1);
    });
  });

  it("validiert jeden Ort gegen das Schema", () => {
    for (const l of SEED_LOCATIONS) {
      const r = seedLocationSchema.safeParse(l);
      if (!r.success) throw new Error(`${l.id}: ${r.error.message}`);
    }
  });

  it("bewahrt japanische Originalnamen und Koordinaten-Strings", () => {
    expect(SEED_LOCATIONS.find((l) => l.id === "loc-022")!.name).toBe("春日大社 二之鳥居");
    expect(SEED_LOCATIONS.find((l) => l.id === "loc-005")!.name).toBe("35°43'35.5\"N 139°41'44.0\"E");
  });

  it("hält Teshima und Nachi aus Variante 3 heraus", () => {
    const teshima = SEED_LOCATIONS.find((l) => l.id === "loc-049")!;
    const nachi = SEED_LOCATIONS.find((l) => l.id === "loc-137")!;
    expect(teshima.day2).toBe(3);
    expect(teshima.day3).toBeNull();
    expect(nachi.day2).toBe(4);
    expect(nachi.day3).toBeNull();
  });

  it("liegt geografisch plausibel in Japan", () => {
    for (const l of SEED_LOCATIONS) {
      if (l.lat === null || l.lng === null) continue;
      expect(l.lat).toBeGreaterThan(30);
      expect(l.lat).toBeLessThan(46);
      expect(l.lng).toBeGreaterThan(128);
      expect(l.lng).toBeLessThan(146);
    }
  });
});

describe("Reiseplan", () => {
  it("hat 17 Tagesbausteine in beiden Varianten", () => {
    for (const v of Object.values(VARIANTS)) {
      expect(v.days).toHaveLength(17);
      v.days.forEach((d, i) => {
        expect(d.day).toBe(i + 1);
        expect(dayPlanSchema.safeParse(d).success).toBe(true);
      });
    }
  });

  it("deckt sich mit der Flugbuchung: 16 Reisetage, 20.10.-04.11.", () => {
    expect(TRIP_DATES).toHaveLength(16);
    expect(TRIP_DATES[0]).toBe("2026-10-20");
    expect(TRIP_DATES[15]).toBe("2026-11-04");
    expect(FLIGHTS.outbound.arriveDate).toBe("2026-10-20");
    expect(FLIGHTS.outbound.arriveTime).toBe("17:30");
    expect(FLIGHTS.inbound.departDate).toBe("2026-11-04");
    expect(FLIGHTS.inbound.departTime).toBe("14:20");
  });

  it("hält in jeder Streich-Option die verbindlichen Nächte ein", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (const c of FLEX_CANDIDATES[variantId]) {
        const plan = buildPlan(variantId, c.day);
        expect(plan.days, `${variantId}/${c.day}`).toHaveLength(16);
        expect(plan.totalNights, `${variantId}/${c.day} Nächte`).toBe(15);
        const nights = (place: string) =>
          plan.days.filter((d) => d.overnight === place).length;
        expect(nights("Tokio"), `${variantId}/${c.day} Tokio`).toBe(3);
        expect(nights("Kyoto"), `${variantId}/${c.day} Kyoto`).toBe(2);
        // Nara darf auf eine Nacht schrumpfen, aber nie ganz entfallen:
        // die sieben Nara-Ziele brauchen mindestens einen Nachmittag vor Ort.
        expect(nights("Nara"), `${variantId}/${c.day} Nara`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("vergibt lückenlose Daten und einen Abflugtag am Ende", () => {
    const plan = buildPlan("variant-3", null);
    plan.days.forEach((d, i) => {
      expect(d.nr).toBe(i + 1);
      expect(d.date).toBe(TRIP_DATES[i]);
    });
    const last = plan.days[plan.days.length - 1];
    expect(last.isDeparture).toBe(true);
    expect(last.date).toBe("2026-11-04");
    expect(last.overnight).toBeNull();
  });

  it("nummeriert Nächte passend zur gewählten Streichung", () => {
    const withBuffer = buildPlan("variant-3", 9);
    expect(withBuffer.days.find((d) => d.blockId === 12)!.overnightLabel).toBe("Kawaguchiko 2/2");
    const withoutBuffer = buildPlan("variant-3", 12);
    expect(withoutBuffer.days.find((d) => d.blockId === 11)!.overnightLabel).toBe("Kawaguchiko");
  });

  it("bietet keine Tokio- oder Kyoto-Tage zum Streichen an", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (const c of FLEX_CANDIDATES[variantId]) {
        const block = VARIANTS[variantId].days.find((d) => d.day === c.day)!;
        expect(["Tokio", "Kyoto"]).not.toContain(block.overnight);
      }
    }
  });

  it("stellt den zweiten Nara-Tag zur Wahl, den ersten nicht", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      const naraBlocks = VARIANTS[variantId].days
        .filter((d) => d.overnight === "Nara")
        .map((d) => d.day);
      const flexible = FLEX_CANDIDATES[variantId]
        .map((c) => c.day)
        .filter((day) => naraBlocks.includes(day));
      expect(flexible, variantId).toEqual([naraBlocks[naraBlocks.length - 1]]);
    }
  });

  it("plant Teshima und Nachi nur in Variante 2", () => {
    const v2 = VARIANTS["variant-2"].days;
    expect(v2[2].title).toContain("Teshima");
    expect(v2[3].title).toContain("Nachi");
    const v3titles = VARIANTS["variant-3"].days.map((d) => d.title).join(" ");
    expect(v3titles).not.toContain("Teshima");
    expect(v3titles).not.toContain("Nachi");
  });

  it("gibt Variante 3 einen ruhigen Ghibli-Tag und zwei Fuji-Nächte", () => {
    const v3 = VARIANTS["variant-3"].days;
    expect(v3[8].title).toContain("Ghibli");
    expect(v3[8].stress).toBe(1);
    expect(v3.filter((d) => (d.overnight ?? "").startsWith("Kawaguchiko"))).toHaveLength(2);
  });

  it("validiert alle Transportsegmente und deckt alle Modi ab", () => {
    for (const v of Object.values(VARIANTS)) {
      for (const s of v.segments) {
        const r = transportSegmentSchema.safeParse(s);
        if (!r.success) throw new Error(`${s.id}: ${r.error.message}`);
      }
    }
    const v2modes = new Set(VARIANTS["variant-2"].segments.map((s) => s.mode));
    expect(v2modes.has("shinkansen")).toBe(true);
    expect(v2modes.has("ferry")).toBe(true);
    expect(v2modes.has("car")).toBe(true);
    expect(v2modes.has("limited-express")).toBe(true);
  });

  it("zeigt Transport auch an Tagen ohne Sehenswürdigkeit", () => {
    for (const v of Object.values(VARIANTS)) {
      for (let day = 1; day <= 17; day++) {
        expect(v.segments.some((s) => s.day === day)).toBe(true);
      }
    }
  });

  it("kennt die Ankunftszeit und bleibt beim Anschluss trotzdem vorsichtig", () => {
    for (const v of Object.values(VARIANTS)) {
      expect(v.segments.filter((s) => s.day === 1).every((s) => s.conditional)).toBe(true);
    }
  });
});

describe("Food-Layer", () => {
  it("ändert die Zahl der Ausgangsorte nicht", () => {
    expect(SEED_LOCATIONS).toHaveLength(138);
    expect(FOOD_SPOTS.every((s) => s.id.startsWith("food-"))).toBe(true);
    expect(new Set(FOOD_SPOTS.map((s) => s.id)).size).toBe(FOOD_SPOTS.length);
  });

  it("verlangt für jeden Anker einen Forumsbeleg oder eine offene Ausnahme", () => {
    for (const s of FOOD_SPOTS) {
      if (s.role !== "anchor" && s.role !== "conditional-anchor") continue;
      const ok = s.evidence !== undefined || s.exception !== undefined;
      expect(ok, `${s.id} ${s.name} ohne Beleg und ohne Ausnahme`).toBe(true);
    }
  });

  it("setzt keinen verworfenen Spot als Anker ein", () => {
    const rejected = new Set(FOOD_SPOTS.filter((s) => s.role === "rejected").map((s) => s.id));
    expect(rejected.size).toBeGreaterThan(0);
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (const p of FOOD_PLANS[variantId]) {
        for (const id of p.anchorIds) {
          expect(rejected.has(id), `${variantId} Tag ${p.day}: ${id} ist verworfen`).toBe(false);
        }
      }
    }
  });

  it("gibt jedem Tag beider Varianten einen Anker und einen Rückfall", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (let day = 1; day <= 17; day++) {
        const plan = foodPlanForDay(variantId, day);
        expect(plan, `${variantId} Tag ${day}`).not.toBeNull();
        expect(plan!.anchors.length, `${variantId} Tag ${day} Anker`).toBeGreaterThan(0);
        expect(
          plan!.backups.length > 0 || plan!.fallback.length > 0,
          `${variantId} Tag ${day} Backup`,
        ).toBe(true);
        expect(plan!.fallback.length).toBeGreaterThan(10);
      }
    }
  });

  it("löst jede referenzierte Food-ID auf", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (const p of FOOD_PLANS[variantId]) {
        for (const id of [...p.anchorIds, ...p.backupIds]) {
          const plan = foodPlanForDay(variantId, p.day)!;
          const found = [...plan.anchors, ...plan.backups].some((s) => s.id === id);
          expect(found, `${variantId} Tag ${p.day}: ${id}`).toBe(true);
        }
      }
    }
  });

  it("behauptet nie garantierte Öffnungszeiten", () => {
    for (const s of FOOD_SPOTS) {
      if (s.verificationState === "researched" || s.verificationState === "terminal-dependent") {
        expect(s.verifiedAt).toBe("2026-08-27");
      }
    }
  });

  it("markiert die Haneda-Spots als terminalabhängig", () => {
    for (const id of ["food-023", "food-024"]) {
      expect(FOOD_SPOTS.find((s) => s.id === id)!.verificationState).toBe("terminal-dependent");
    }
  });

  it("nutzt für Ryokan-Dinner den Quelltyp lodging-meal", () => {
    for (const id of ["food-007", "food-016", "food-019"]) {
      expect(FOOD_SPOTS.find((s) => s.id === id)!.source).toBe("lodging-meal");
    }
  });

  it("kennzeichnet Listen-Spots getrennt von kuratierten Spots", () => {
    const plan = foodPlanForDay("variant-3", 2)!;
    const all = [...plan.anchors, ...plan.backups];
    const fromList = all.filter((s) => s.source === "google-maps-list");
    const curated = all.filter((s) => s.source === "research-addition");
    expect(fromList.length).toBeGreaterThan(0);
    expect(curated.length).toBeGreaterThan(0);
    expect(fromList.every((s) => s.verificationState === "list-origin")).toBe(true);
    // Ein gespeicherter Pin allein macht noch keinen Anker.
    expect(fromList.every((s) => s.role === "fallback")).toBe(true);
  });
});
