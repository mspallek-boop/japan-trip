/**
 * Die Sonnenrechnung wird gegen veröffentlichte Zeiten geprüft, nicht gegen
 * sich selbst. Toleranz: 4 Minuten — das ist die Genauigkeit, die die
 * NOAA-Näherung für diese Breiten hergibt, und für einen Reiseplan reichlich.
 */
import { describe, expect, it } from "vitest";
import { sunTimes, sunProgress, isDaylight, goldenHourStart } from "../lib/sun";

const TOKIO = { lat: 35.6895, lng: 139.6917 };
const OSAKA = { lat: 34.6937, lng: 135.5023 };
const NAGANO = { lat: 36.6486, lng: 138.1811 };

function hhmm(min: number): string {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function minutes(s: string): number {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}
/** Abweichung in Minuten gegen einen erwarteten Uhrzeit-String. */
function off(actual: number, expected: string): number {
  return Math.abs(actual - minutes(expected));
}

describe("Sonnenzeiten gegen veröffentlichte Werte", () => {
  it("Tokio am 20. Oktober 2026", () => {
    const s = sunTimes("2026-10-20", TOKIO.lat, TOKIO.lng);
    // Veröffentlicht: Aufgang 05:51, Untergang 17:03 JST.
    expect(off(s.sunrise, "05:51"), `Aufgang war ${hhmm(s.sunrise)}`).toBeLessThanOrEqual(4);
    expect(off(s.sunset, "17:03"), `Untergang war ${hhmm(s.sunset)}`).toBeLessThanOrEqual(4);
  });

  it("Tokio am 5. November 2026 — der Tag ist kürzer geworden", () => {
    const s = sunTimes("2026-11-05", TOKIO.lat, TOKIO.lng);
    // Veröffentlicht: Aufgang 06:05, Untergang 16:47 JST.
    expect(off(s.sunrise, "06:05"), `Aufgang war ${hhmm(s.sunrise)}`).toBeLessThanOrEqual(4);
    expect(off(s.sunset, "16:47"), `Untergang war ${hhmm(s.sunset)}`).toBeLessThanOrEqual(4);
  });

  it("Osaka liegt westlicher und bekommt später Sonne als Tokio", () => {
    const t = sunTimes("2026-10-21", TOKIO.lat, TOKIO.lng);
    const o = sunTimes("2026-10-21", OSAKA.lat, OSAKA.lng);
    // 4,2° Längenunterschied entsprechen rund 17 Minuten.
    expect(o.sunset - t.sunset).toBeGreaterThan(12);
    expect(o.sunset - t.sunset).toBeLessThan(22);
  });

  it("Nagano liegt nördlicher und hat den kürzeren Tag", () => {
    const n = sunTimes("2026-10-29", NAGANO.lat, NAGANO.lng);
    const o = sunTimes("2026-10-29", OSAKA.lat, OSAKA.lng);
    expect(n.daylightMin).toBeLessThan(o.daylightMin);
  });

  it("Dämmerung umschließt den lichten Tag", () => {
    const s = sunTimes("2026-10-25", TOKIO.lat, TOKIO.lng);
    expect(s.dawn).toBeLessThan(s.sunrise);
    expect(s.dusk).toBeGreaterThan(s.sunset);
    // Bürgerliche Dämmerung dauert in diesen Breiten etwa eine halbe Stunde.
    expect(s.sunrise - s.dawn).toBeGreaterThan(20);
    expect(s.sunrise - s.dawn).toBeLessThan(40);
  });

  it("Mittag liegt zwischen Auf- und Untergang", () => {
    const s = sunTimes("2026-10-25", TOKIO.lat, TOKIO.lng);
    expect(s.solarNoon).toBeGreaterThan(s.sunrise);
    expect(s.solarNoon).toBeLessThan(s.sunset);
    // und genau in der Mitte
    expect(Math.abs(s.solarNoon - (s.sunrise + s.sunset) / 2)).toBeLessThan(1);
  });

  it("in Japan geht die Sonne immer auf", () => {
    for (const d of ["2026-10-20", "2026-11-05", "2026-12-21", "2026-06-21"]) {
      expect(sunTimes(d, NAGANO.lat, NAGANO.lng).polar, d).toBe(false);
    }
  });

  it("der Tag ist im Juni deutlich länger als im Dezember", () => {
    const sommer = sunTimes("2026-06-21", TOKIO.lat, TOKIO.lng);
    const winter = sunTimes("2026-12-21", TOKIO.lat, TOKIO.lng);
    expect(sommer.daylightMin - winter.daylightMin).toBeGreaterThan(240);
  });
});

describe("Ableitungen für die Anzeige", () => {
  const s = sunTimes("2026-10-22", TOKIO.lat, TOKIO.lng);

  it("Fortschritt ist 0 beim Aufgang und 1 beim Untergang", () => {
    expect(sunProgress(s.sunrise, s)).toBeCloseTo(0, 5);
    expect(sunProgress(s.sunset, s)).toBeCloseTo(1, 5);
    expect(sunProgress((s.sunrise + s.sunset) / 2, s)).toBeCloseTo(0.5, 5);
  });

  it("erkennt Tag und Nacht", () => {
    expect(isDaylight(s.sunrise + 60, s)).toBe(true);
    expect(isDaylight(s.sunrise - 60, s)).toBe(false);
    expect(isDaylight(s.sunset + 30, s)).toBe(false);
  });

  it("goldene Stunde endet mit dem Untergang", () => {
    expect(s.sunset - goldenHourStart(s)).toBe(60);
  });
});
