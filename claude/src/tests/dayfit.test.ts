/**
 * Tagesbezogene Einstellungen: Losgeh-Zeit, Pausen und Handreihenfolge.
 *
 * Diese Tests halten drei Zusagen fest, die im Angriff gebrochen waren:
 * die Einstellungen gehören zur Variante, die Losgeh-Zeit darf die Landung
 * nicht aushebeln, und eine unsinnige Uhrzeit wird nicht stillschweigend
 * umgedeutet.
 */
import { describe, expect, it } from "vitest";
import { dayWindow, DAY_START } from "../lib/feasibility";
import { breaksFor, dayKey, dayStartFor, orderFor } from "../lib/dayfit";
import { migrateDayOrder } from "../lib/store";
import type { UserState } from "../lib/schema";

const base: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

describe("Tageseinstellungen gehören zur Variante", () => {
  it("trägt eine Losgeh-Zeit nicht in die andere Variante", () => {
    const app: UserState = {
      ...base,
      dayStart: { [dayKey("variant-3", 6)]: "07:00" },
    };
    // Baustein 6 ist in Variante 3 ein Kyoto-Tag, in Variante 2 ein Nara-Tag.
    expect(dayStartFor(app, "variant-3", 6)).toBe("07:00");
    expect(dayStartFor(app, "variant-2", 6)).toBeNull();
  });

  it("trägt Pausen nicht in die andere Variante", () => {
    const app: UserState = {
      ...base,
      dayBreaks: { [dayKey("variant-3", 6)]: [{ afterId: "loc-001", min: 30 }] },
    };
    expect(breaksFor(app, "variant-3", 6)).toHaveLength(1);
    expect(breaksFor(app, "variant-2", 6)).toBeUndefined();
  });

  it("hebt eine alte, variantenlose Reihenfolge auf die aktive Variante", () => {
    // Reihenfolgen aus früheren Versionen dürfen nicht verlorengehen — aber sie
    // gehören der Variante, unter der sie entstanden sind.
    const app = migrateDayOrder({ ...base, dayOrder: { "6": ["loc-001", "loc-002"] } });
    expect(orderFor(app, "variant-3", 6)).toEqual(["loc-001", "loc-002"]);
    // ... und eben NICHT der anderen Variante, wo Baustein 6 ein anderer Tag ist.
    expect(orderFor(app, "variant-2", 6)).toBeUndefined();
    expect(app.dayOrder?.["6"]).toBeUndefined();
  });

  it("überschreibt beim Heben keinen bereits vorhandenen neuen Schlüssel", () => {
    const app = migrateDayOrder({
      ...base,
      dayOrder: { "6": ["alt"], [dayKey("variant-3", 6)]: ["neu"] },
    });
    expect(orderFor(app, "variant-3", 6)).toEqual(["neu"]);
    expect(app.dayOrder?.["6"]).toBeUndefined();
  });
});

describe("Losgeh-Zeit im Tagesfenster", () => {
  it("verschiebt einen normalen Tag nach hinten", () => {
    const w = dayWindow({ startOverride: "11:00" });
    expect(w.start).toBe(11 * 60);
  });

  it("darf am Ankunftstag nicht vor die Landung rutschen", () => {
    // Landung 17:30 + 75 min Immigration = frühestens 18:45.
    const w = dayWindow({ isArrival: true, arrivalTime: "17:30", startOverride: "09:00" });
    expect(w.start).toBe(18 * 60 + 45);
  });

  it("darf am Ankunftstag aber später beginnen", () => {
    const w = dayWindow({ isArrival: true, arrivalTime: "17:30", startOverride: "19:30" });
    expect(w.start).toBe(19 * 60 + 30);
  });

  it("bleibt am Abflugtag im Fenster", () => {
    const w = dayWindow({ isDeparture: true, airportDeadline: "11:20", startOverride: "18:00" });
    expect(w.start).toBe(w.end);
  });

  it("ignoriert eine unsinnige Uhrzeit, statt sie umzudeuten", () => {
    // "12:99" wurde früher als 13:39 gerechnet, während das Zeitfeld leer blieb.
    expect(dayWindow({ startOverride: "12:99" }).start).toBe(DAY_START);
    expect(dayWindow({ startOverride: "25:00" }).start).toBe(DAY_START);
    expect(dayWindow({ startOverride: "quatsch" }).start).toBe(DAY_START);
  });
});
