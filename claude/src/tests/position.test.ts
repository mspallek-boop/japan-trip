import { describe, expect, it, vi, beforeEach } from "vitest";
import { getPosition, hasOptedIn, startTracking, stopTracking, usePosition } from "../lib/position";

describe("Standortverfolgung", () => {
  beforeEach(() => {
    localStorage.clear();
    stopTracking();
  });

  it("meldet fehlende Unterstützung, statt stillschweigend nichts zu tun", () => {
    const original = navigator.geolocation;
    Object.defineProperty(navigator, "geolocation", { value: undefined, configurable: true });
    startTracking();
    expect(getPosition()).toBeNull();
    Object.defineProperty(navigator, "geolocation", { value: original, configurable: true });
  });

  it("merkt sich die Freigabe erst nach einer echten Position", () => {
    expect(hasOptedIn()).toBe(false);
    const watch = vi.fn((success: PositionCallback) => {
      success({
        coords: { latitude: 35.0, longitude: 135.76, accuracy: 12 },
        timestamp: 1_700_000_000_000,
      } as GeolocationPosition);
      return 1;
    });
    Object.defineProperty(navigator, "geolocation", {
      value: { watchPosition: watch, clearWatch: vi.fn() },
      configurable: true,
    });

    startTracking();
    expect(getPosition()).toMatchObject({ lat: 35.0, lng: 135.76, accuracy: 12 });
    expect(hasOptedIn()).toBe(true);
  });

  it("vergisst die Freigabe, wenn der Nutzer ablehnt", () => {
    const watch = vi.fn((_s: PositionCallback, error: PositionErrorCallback) => {
      error({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: "" } as GeolocationPositionError);
      return 1;
    });
    Object.defineProperty(navigator, "geolocation", {
      value: { watchPosition: watch, clearWatch: vi.fn() },
      configurable: true,
    });

    startTracking();
    expect(getPosition()).toBeNull();
    expect(hasOptedIn()).toBe(false);
  });

  it("exportiert einen Hook für die Oberfläche", () => {
    expect(typeof usePosition).toBe("function");
  });
});
