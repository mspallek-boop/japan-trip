import { describe, expect, it } from "vitest";
import { travelMinutes } from "../lib/travel";

/**
 * Die Schätzung muss reale Verbindungen ungefähr treffen. Genau werden kann sie
 * ohne Routing-API nicht, aber sie darf nicht um Faktoren danebenliegen.
 */
describe("Wegzeitschätzung", () => {
  const cases: Array<[string, number, "city" | "car", number, number]> = [
    // Beschreibung, Luftlinie km, Modus, erwartet min, erwartet max
    ["Kyoto Hbf → Fushimi Inari", 2.8, "city", 15, 25],
    ["Shibuya → Asakusa", 8.5, "city", 30, 50],
    ["Nara Hbf → Kasuga-Taisha", 2.5, "city", 15, 25],
    ["Kawaguchiko → Chureito", 5.0, "car", 10, 25],
    ["kurzer Fußweg", 0.6, "city", 5, 15],
    ["Tagesausflug übers Land", 60, "car", 60, 100],
  ];

  for (const [label, km, mode, min, max] of cases) {
    it(`trifft ${label} plausibel`, () => {
      const t = travelMinutes(km, mode);
      expect(t, `${label}: ${t} min`).toBeGreaterThanOrEqual(min);
      expect(t, `${label}: ${t} min`).toBeLessThanOrEqual(max);
    });
  }

  it("wächst monoton mit der Entfernung", () => {
    let last = 0;
    for (const km of [0.3, 1, 3, 8, 20, 50, 120]) {
      const t = travelMinutes(km);
      expect(t).toBeGreaterThanOrEqual(last);
      last = t;
    }
  });

  it("rechnet mit dem Auto auf mittlerer Strecke schneller als mit Nahverkehr", () => {
    expect(travelMinutes(30, "car")).toBeLessThan(travelMinutes(30, "city"));
  });

  it("veranschlagt für sehr kurze Wege trotzdem eine Mindestzeit", () => {
    expect(travelMinutes(0.05)).toBeGreaterThanOrEqual(5);
    expect(travelMinutes(0)).toBe(0);
  });
});
