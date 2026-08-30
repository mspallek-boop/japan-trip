import { describe, expect, it } from "vitest";
import { dayDiff, formatMinutes, tokyoToday, tripPosition } from "../lib/time";
import { sunTimes } from "../lib/sun";
import { haversineKm, mercator, parseDms, projector } from "../lib/geo";
import { diffSnapshot, normalizeName, parseCsv, parseCsvLocations, parseKml, feedAdapter, SyncApiUnavailableError } from "../lib/sync";
import { suggestDay, travelMinutes, nearbySuggestions, DEFAULT_SUGGEST_CONFIG } from "../lib/suggest";
import { resolveLocations, variantDay, locationsForDay, dayStats } from "../lib/trip";
import { buildPlan, defaultDroppedDay } from "../lib/plan";
import { FLEX_CANDIDATES } from "../data/itinerary";
import { SEED_LOCATIONS } from "../data/locations";
import type { UserState } from "../lib/schema";

const baseState: UserState = {
  version: 1, variantId: "variant-3", progress: {}, bookings: {},
  reviewQueue: [], syncLog: [], arrivalTime: "17:30", droppedDay: {}, dayTrade: {},
  listStatus: null, feedUrl: null, customLocations: [],
};

describe("Zeitlogik in Asia/Tokyo", () => {
  it("nutzt Tokio-Zeit unabhängig von der Gerätezeitzone", () => {
    // 2026-10-24 16:30 UTC ist in Tokio bereits der 25. (UTC+9)
    expect(tokyoToday(new Date("2026-10-24T16:30:00Z"))).toBe("2026-10-25");
    expect(tokyoToday(new Date("2026-10-24T14:59:00Z"))).toBe("2026-10-24");
  });

  it("berechnet den richtigen Reisetag", () => {
    expect(tripPosition(new Date("2026-10-20T03:00:00Z")).day).toBe(1);
    expect(tripPosition(new Date("2026-10-20T03:00:00Z")).phase).toBe("during");
    expect(tripPosition(new Date("2026-10-28T03:00:00Z")).day).toBe(9);
    expect(tripPosition(new Date("2026-11-04T03:00:00Z")).day).toBe(16);
  });

  it("erkennt vorher und nachher", () => {
    const before = tripPosition(new Date("2026-10-10T03:00:00Z"));
    expect(before.phase).toBe("before");
    expect(before.daysUntil).toBe(10);
    expect(tripPosition(new Date("2026-11-05T03:00:00Z")).phase).toBe("after");
  });

  it("wechselt in Tokio-Zeit, nicht in UTC", () => {
    // 19.10. 16:00 UTC = 20.10. 01:00 in Tokio -> Reise läuft schon
    expect(tripPosition(new Date("2026-10-19T16:00:00Z")).phase).toBe("during");
  });

  it("rechnet Tagesabstände korrekt über Monatsgrenzen", () => {
    expect(dayDiff("2026-10-20", "2026-11-04")).toBe(15);
    expect(dayDiff("2026-10-31", "2026-11-01")).toBe(1);
  });

  it("lässt den Sonnenuntergang über die Reise früher werden", () => {
    const tokio = { lat: 35.6895, lng: 139.6917 };
    expect(sunTimes("2026-10-20", tokio.lat, tokio.lng).sunset)
      .toBeGreaterThan(sunTimes("2026-11-04", tokio.lat, tokio.lng).sunset);
  });

  it("formatiert Minuten lesbar", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(120)).toBe("2 h");
    expect(formatMinutes(150)).toBe("2 h 30 min");
  });
});

describe("Geometrie", () => {
  it("misst bekannte Distanzen plausibel", () => {
    // Tokio - Osaka Luftlinie ca. 400 km
    const km = haversineKm(35.6812, 139.7671, 34.7025, 135.4959);
    expect(km).toBeGreaterThan(380);
    expect(km).toBeLessThan(420);
  });

  it("parst DMS-Koordinaten aus Ortsnamen", () => {
    expect(parseDms("34°59'41.2\"N 135°47'03.7\"E")).toEqual({ lat: 34.99478, lng: 135.78436 });
    expect(parseDms("Fushimi Inari-Taisha")).toBeNull();
  });

  it("projiziert nordwärts nach oben und ostwärts nach rechts", () => {
    const north = mercator(40, 140);
    const south = mercator(35, 140);
    expect(north.y).toBeLessThan(south.y);
    expect(mercator(35, 141).x).toBeGreaterThan(mercator(35, 139).x);
  });

  it("bildet Bounds verzerrungsfrei in die Fläche ab", () => {
    const p = projector({ minLat: 34, maxLat: 36, minLng: 135, maxLng: 140 }, 600, 600, 0);
    const a = p(35, 135);
    const b = p(35, 140);
    const c = p(34, 137.5);
    expect(b.x).toBeGreaterThan(a.x);
    expect(c.y).toBeGreaterThan(p(36, 137.5).y);
  });
});

describe("Variantenwechsel", () => {
  it("ändert Tageszuordnungen, nicht den Fortschritt", () => {
    const withProgress: UserState = {
      ...baseState,
      progress: { "loc-125": { locationId: "loc-125", state: "done", note: "früh morgens" } },
    };
    const v3 = resolveLocations(withProgress);
    const v2 = resolveLocations({ ...withProgress, variantId: "variant-2" });

    const a = v3.find((l) => l.id === "loc-125")!;
    const b = v2.find((l) => l.id === "loc-125")!;
    expect(a.day).toBe(5);
    expect(b.day).toBe(7);
    expect(a.state).toBe("done");
    expect(b.state).toBe("done");
    expect(b.note).toBe("früh morgens");
  });

  it("laesst Seed-Hinweis und Nutzernotiz nebeneinander bestehen", () => {
    const withNote: UserState = {
      ...baseState,
      progress: { "loc-020": { locationId: "loc-020", state: "planned", note: "18:30 Slot" } },
    };
    const l = resolveLocations(withNote).find((x) => x.id === "loc-020")!;
    expect(l.hint).toBe("Ticket im Voraus buchen");
    expect(l.note).toBe("18:30 Slot");
  });

  it("markiert Teshima in Variante 3 als nicht eingeplant", () => {
    const v3 = resolveLocations(baseState).find((l) => l.id === "loc-049")!;
    expect(v3.excluded).toBe(true);
    expect(v3.day).toBeNull();
    const v2 = resolveLocations({ ...baseState, variantId: "variant-2" }).find((l) => l.id === "loc-049")!;
    expect(v2.excluded).toBe(false);
    expect(v2.day).toBe(3);
  });

  it("lässt manuelle Locks jede Variante überstimmen", () => {
    const locked: UserState = {
      ...baseState,
      progress: { "loc-049": { locationId: "loc-049", state: "planned", lockedDay: 6 } },
    };
    const l = resolveLocations(locked).find((x) => x.id === "loc-049")!;
    expect(l.day).toBe(6);
    expect(l.locked).toBe(true);
    expect(l.excluded).toBe(false);
  });

  it("ordnet jeden Ort einem gültigen Tag oder null zu", () => {
    for (const l of SEED_LOCATIONS) {
      for (const v of ["variant-2", "variant-3"] as const) {
        const d = variantDay(l, v);
        if (d !== null) { expect(d).toBeGreaterThanOrEqual(1); expect(d).toBeLessThanOrEqual(17); }
      }
    }
  });

  it("füllt in beiden Varianten alle Kernregionen mit Orten", () => {
    for (const v of ["variant-2", "variant-3"] as const) {
      const all = resolveLocations({ ...baseState, variantId: v });
      const daysWithGoals = Array.from({ length: 17 }, (_, i) => i + 1)
        .filter((d) => locationsForDay(all, d).length > 0);
      expect(daysWithGoals.length).toBeGreaterThanOrEqual(13);
    }
  });
});

describe("Interaktives Tage-Streichen", () => {
  it("faltet die Orte des gestrichenen Tages in den Nachbartag", () => {
    // Variante 3, Fuji-Wetterpuffer (Baustein 12) gestrichen
    const withBuffer = resolveLocations({ ...baseState, droppedDay: { "variant-3": 9 } });
    const withoutBuffer = resolveLocations({ ...baseState, droppedDay: { "variant-3": 12 } });

    const chureito = "loc-108";
    expect(withBuffer.find((l) => l.id === chureito)!.day).toBe(12);
    expect(withoutBuffer.find((l) => l.id === chureito)!.day).toBe(11);
    expect(withoutBuffer.find((l) => l.id === chureito)!.droppedWithDay).toBe(false);
  });

  it("verliert keinen einzigen Ort, egal welcher Tag gestrichen wird", () => {
    for (const variantId of ["variant-2", "variant-3"] as const) {
      for (const c of FLEX_CANDIDATES[variantId]) {
        const all = resolveLocations({ ...baseState, variantId, droppedDay: { [variantId]: c.day } });
        expect(all).toHaveLength(138);
      }
    }
  });

  it("markiert Orte ehrlich als entfallen, wenn es kein Faltziel gibt", () => {
    // Variante 2, Nachi-Tag gestrichen: Nachi und Wakayama haben kein Ausweichziel
    const all = resolveLocations({
      ...baseState, variantId: "variant-2", droppedDay: { "variant-2": 4 },
    });
    const nachi = all.find((l) => l.id === "loc-137")!;
    expect(nachi.day).toBeNull();
    expect(nachi.droppedWithDay).toBe(true);
    expect(nachi.excluded).toBe(true);
  });

  it("lässt einen manuellen Lock die Streichung überstimmen", () => {
    const all = resolveLocations({
      ...baseState, variantId: "variant-2",
      droppedDay: { "variant-2": 4 },
      progress: { "loc-137": { locationId: "loc-137", state: "planned", lockedDay: 6 } },
    });
    const nachi = all.find((l) => l.id === "loc-137")!;
    expect(nachi.day).toBe(6);
    expect(nachi.droppedWithDay).toBe(false);
  });

  it("fällt bei unbekannter Streichung auf die Vorauswahl zurück", () => {
    expect(buildPlan("variant-3", 99).droppedDay).toBe(defaultDroppedDay("variant-3"));
    expect(buildPlan("variant-3", null).droppedDay).toBe(12);
    expect(buildPlan("variant-2", null).droppedDay).toBe(4);
  });

  it("wechselt die Streichung ohne Fortschrittsverlust", () => {
    const progress = { "loc-108": { locationId: "loc-108", state: "done" as const, note: "Sonnenaufgang" } };
    const a = resolveLocations({ ...baseState, progress, droppedDay: { "variant-3": 12 } });
    const b = resolveLocations({ ...baseState, progress, droppedDay: { "variant-3": 9 } });
    for (const set of [a, b]) {
      const l = set.find((x) => x.id === "loc-108")!;
      expect(l.state).toBe("done");
      expect(l.note).toBe("Sonnenaufgang");
    }
  });

  it("markiert genau einen Tag als Faltziel", () => {
    const plan = buildPlan("variant-3", 12);
    const folded = plan.days.filter((d) => d.foldedFrom.length > 0);
    expect(folded).toHaveLength(1);
    expect(folded[0].blockId).toBe(11);
  });
});

describe("Sync", () => {
  it("ist idempotent: derselbe Snapshot ergibt beim zweiten Mal nichts Neues", () => {
    const existing = SEED_LOCATIONS.map((l) => ({ id: l.id, name: l.name, lat: l.lat, lng: l.lng }));
    const snapshot = SEED_LOCATIONS.map((l) => ({ name: l.name, lat: l.lat, lng: l.lng }));
    const first = diffSnapshot(snapshot, existing);
    expect(first.added).toHaveLength(0);
    expect(first.removedUpstream).toHaveLength(0);
    const second = diffSnapshot(snapshot, existing);
    expect(second.added).toHaveLength(0);
  });

  it("erkennt Duplikate über Namensnormalisierung", () => {
    const existing = [{ id: "loc-125", name: "Fushimi Inari-Taisha", lat: 34.96714, lng: 135.77264 }];
    const d = diffSnapshot([{ name: "fushimi inari-taisha", lat: null, lng: null }], existing);
    expect(d.added).toHaveLength(0);
  });

  it("erkennt Duplikate über Nähe trotz anderem Namen", () => {
    const existing = [{ id: "loc-125", name: "Fushimi Inari-Taisha", lat: 34.96714, lng: 135.77264 }];
    const d = diffSnapshot([{ name: "伏見稲荷大社", lat: 34.96720, lng: 135.77270 }], existing);
    expect(d.added).toHaveLength(0);
  });

  it("meldet fehlende Orte als removed-upstream statt sie zu löschen", () => {
    const existing = [
      { id: "loc-001", name: "A", lat: 35, lng: 135 },
      { id: "loc-002", name: "B", lat: 36, lng: 136 },
    ];
    const d = diffSnapshot([{ name: "A", lat: 35, lng: 135 }], existing);
    expect(d.removedUpstream.map((r) => r.id)).toEqual(["loc-002"]);
  });

  it("normalisiert Namen mit japanischen Leerzeichen", () => {
    expect(normalizeName("春日大社 二之鳥居")).toBe(normalizeName("春日大社　二之鳥居"));
  });

  it("parst CSV inklusive Anführungszeichen", () => {
    const rows = parseCsv('name,lat,lng\n"Kagari, Ginza",35.67,139.76\n');
    expect(rows[1][0]).toBe("Kagari, Ginza");
    expect(rows[1][1]).toBe("35.67");
  });

  it("liest CSV-Orte inklusive Koordinaten aus URLs", () => {
    const items = parseCsvLocations('name,url\nTest,"https://maps.google.com/?q=35.1,135.2"\n');
    expect(items[0]).toMatchObject({ name: "Test", lat: 35.1, lng: 135.2 });
  });

  it("liest KML-Placemarks", () => {
    const kml = `<?xml version="1.0"?><kml><Document><Placemark>
      <name>Kinosaki</name><Point><coordinates>134.81389,35.625,0</coordinates></Point>
    </Placemark></Document></kml>`;
    const items = parseKml(kml);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ name: "Kinosaki", lat: 35.625, lng: 134.81389 });
  });

  it("verlangt für den Feed-Adapter eine echte Quelle", async () => {
    await expect(
      feedAdapter.fetchSnapshot({ kind: "public-shared-list" }),
    ).rejects.toThrow(SyncApiUnavailableError);
  });
});

describe("Tagesvorschläge", () => {
  const all = resolveLocations(baseState);

  it("schlägt für einen Kyoto-Ort einen Kyoto-Tag vor", () => {
    // Direkt neben Kiyomizu-dera
    const s = suggestDay({ lat: 34.9950, lng: 135.7855, region: "Kyoto", durationMin: 45 }, all, "variant-3");
    expect([5, 6]).toContain(s.day);
    expect(s.reasons.length).toBeGreaterThan(0);
  });

  it("verweigert ohne Koordinate eine Zuordnung", () => {
    const s = suggestDay({ lat: null, lng: null, region: "Tokio" }, all, "variant-3");
    expect(s.day).toBeNull();
    expect(s.confidence).toBe("niedrig");
  });

  it("findet für einen weit entfernten Punkt keinen Tag", () => {
    // Sapporo, kommt in keiner Variante vor
    const s = suggestDay({ lat: 43.0618, lng: 141.3545, region: "Hokkaido" }, all, "variant-3");
    expect(s.day).toBeNull();
  });

  it("nutzt in der Stadt eine engere Schwelle als auf dem Land", () => {
    expect(DEFAULT_SUGGEST_CONFIG.cityKm).toBe(2.5);
    expect(DEFAULT_SUGGEST_CONFIG.ruralKm).toBe(20);
  });

  it("liefert immer eine nachvollziehbare Begründung", () => {
    const s = suggestDay({ lat: 34.6873, lng: 135.5262, region: "Osaka" }, all, "variant-3");
    expect(s.reasons.join(" ")).toMatch(/\w/);
  });

  it("schätzt Wegzeiten monoton", () => {
    expect(travelMinutes(0.5)).toBeLessThan(travelMinutes(1.4));
    expect(travelMinutes(1.4)).toBeLessThan(travelMinutes(10));
  });
});

describe("Heute noch machbar", () => {
  const all = resolveLocations(baseState);

  it("schlägt nur offene Orte in Reichweite vor", () => {
    const near = nearbySuggestions(all, 6, { lat: 35.0036, lng: 135.7786 }, 10 * 60, "2026-10-25", 3);
    expect(near.length).toBeGreaterThan(0);
    for (const s of near) {
      expect(s.distanceKm).toBeLessThanOrEqual(3);
      expect(s.location.state).toBe("planned");
    }
  });

  it("warnt abends vor Aussichts- und Naturzielen", () => {
    const late = nearbySuggestions(all, 6, { lat: 35.0036, lng: 135.7786 }, 20 * 60, "2026-10-25", 3);
    expect(late.every((s) => !s.fitsBeforeDark || s.extraMinutes < 60)).toBe(true);
  });

  it("liefert ohne Ausgangspunkt nichts", () => {
    expect(nearbySuggestions(all, 6, null, 600, "2026-10-25")).toHaveLength(0);
  });

  it("blendet erledigte Orte aus", () => {
    const done = resolveLocations({
      ...baseState,
      progress: { "loc-133": { locationId: "loc-133", state: "done" } },
    });
    const near = nearbySuggestions(done, 6, { lat: 34.99806, lng: 135.78 }, 10 * 60, "2026-10-25", 3);
    expect(near.some((s) => s.location.id === "loc-133")).toBe(false);
  });
});

describe("Tagesstatistik", () => {
  it("zählt offene und erledigte Ziele getrennt", () => {
    const st = dayStats(resolveLocations(baseState), "variant-3", 2);
    expect(st.total).toBeGreaterThan(0);
    expect(st.done).toBe(0);
    expect(st.open).toBe(st.total);
    expect(st.transportMinutes).toBeGreaterThan(0);
  });

  it("berücksichtigt erledigte Ziele", () => {
    const st = dayStats(
      resolveLocations({
        ...baseState,
        progress: { "loc-118": { locationId: "loc-118", state: "done" } },
      }),
      "variant-3", 2,
    );
    expect(st.done).toBe(1);
  });
});
