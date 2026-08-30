import { describe, expect, it } from "vitest";
import {
  googleMapsUrl, googleDirectionsUrl, isCoordinateName, mapsQuery, namedMapsUrl,
} from "../lib/trip";
import { SEED_LOCATIONS } from "../data/locations";
import type { SeedLocation } from "../data/locations";

function seed(patch: Partial<SeedLocation>): SeedLocation {
  return {
    id: "t", order: 1, region: "Osaka", name: "Test", category: "food",
    lat: 34.7, lng: 135.5, precision: "known", day2: 2, day3: 2,
    priority: "normal", durationMin: 60, ...patch,
  };
}

describe("Google-Maps-Suchlink bauen", () => {
  it("sucht benannte Orte nach Namen, nicht nach der groben Koordinate", () => {
    // Der gemeldete Fehler: loc-120 liegt auf 34.70167,135.50000 (gerundet),
    // Google setzte den Pin exakt daneben statt auf das Lokal.
    const loc = seed({ name: "一番手 お初天神店", lat: 34.70167, lng: 135.5 });
    expect(mapsQuery(loc)).toBe("一番手 お初天神店 Osaka");
    const url = googleMapsUrl(loc);
    expect(url).toContain(encodeURIComponent("一番手 お初天神店 Osaka"));
    expect(url).not.toContain("34.70167");
  });

  it("nimmt für reine Koordinaten-Namen die Koordinate", () => {
    const loc = seed({ name: '34°59\'41.2"N 135°47\'03.7"E (Fotospot)', lat: 34.99478, lng: 135.78436, region: "Kyoto" });
    expect(isCoordinateName(loc.name)).toBe(true);
    expect(mapsQuery(loc)).toBe("34.99478,135.78436");
  });

  it("erkennt echte Namen als Nicht-Koordinate", () => {
    expect(isCoordinateName("Ghibli Park")).toBe(false);
    expect(isCoordinateName("Kamakura")).toBe(false);
    expect(isCoordinateName('35°43\'35.5"N 139°41\'44.0"E')).toBe(true);
  });

  it("hängt nur den ersten Teil einer Doppelregion an", () => {
    expect(namedMapsUrl("Hakone-Schrein", "Kanagawa / Hakone")).toContain(
      encodeURIComponent("Hakone-Schrein Kanagawa"),
    );
  });

  it("baut die Route über denselben Suchbegriff", () => {
    const loc = seed({ name: "Ghibli Park", region: "Aichi" });
    expect(googleDirectionsUrl(loc)).toContain(encodeURIComponent("Ghibli Park Aichi"));
  });

  it("jeder Seed-Ort liefert eine nicht-leere, benennbare Suche", () => {
    for (const loc of SEED_LOCATIONS) {
      const q = mapsQuery(loc);
      expect(q.length).toBeGreaterThan(0);
      // Benannte Orte werden nie auf eine nackte Koordinate reduziert.
      if (!isCoordinateName(loc.name)) expect(q).toContain(loc.name);
    }
  });
});
