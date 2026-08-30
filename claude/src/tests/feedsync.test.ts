/**
 * Der automatische Listenabgleich.
 *
 * Die wichtigste Zusage ist nicht, dass er etwas findet, sondern was er NICHT
 * tut: Er schreibt nie von selbst in den Reiseplan und löscht nie einen Ort,
 * der in der Quelle fehlt.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ingestText, syncFeed } from "../lib/feedSync";
import { getState, resetAll, setFeedUrl } from "../lib/store";

/** Eine My-Maps-KML mit zwei Orten, die es im Seed nicht gibt. */
const KML = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
  <Placemark><name>Testcafé Nakameguro</name>
    <Point><coordinates>139.6990,35.6440,0</coordinates></Point></Placemark>
  <Placemark><name>Testschrein Yanaka</name>
    <Point><coordinates>139.7660,35.7270,0</coordinates></Point></Placemark>
</Document></kml>`;

beforeEach(() => {
  resetAll();
  vi.restoreAllMocks();
});

describe("Listenabgleich", () => {
  it("legt neue Orte in die Prüfliste, nicht in den Plan", async () => {
    const vorherOrte = getState().customLocations.length;
    const r = await ingestText(KML, "test");

    expect(r.read).toBe(2);
    expect(r.fresh).toBe(2);
    // Die Prüfliste füllt sich …
    expect(getState().reviewQueue).toHaveLength(2);
    // … der Plan bleibt unangetastet, bis der Nutzer entscheidet.
    expect(getState().customLocations).toHaveLength(vorherOrte);
  });

  it("löscht nie Seed-Orte, die in der Quelle fehlen", async () => {
    const r = await ingestText(KML, "test");
    // Die KML kennt die 138 Seed-Orte nicht — gemeldet, aber nichts gelöscht.
    expect(r.missing).toBeGreaterThan(0);
    expect(getState().progress).toEqual({});
  });

  it("nimmt denselben Ort nicht zweimal in die Prüfliste", async () => {
    await ingestText(KML, "test");
    const zweiter = await ingestText(KML, "test");
    expect(zweiter.fresh).toBe(0);
    expect(getState().reviewQueue).toHaveLength(2);
  });

  it("meldet leere Quellen ehrlich, statt sie zu verschlucken", async () => {
    const r = await ingestText("<kml></kml>", "test");
    expect(r.read).toBe(0);
    expect(r.message).toMatch(/Keine Orte erkannt/);
    expect(getState().syncLog[0]?.status).toBe("empty");
  });

  it("schreibt jeden Lauf ins Protokoll", async () => {
    await ingestText(KML, "meine-karte");
    const log = getState().syncLog[0];
    expect(log.source).toBe("meine-karte");
    expect(log.status).toBe("ok");
    expect(log.added).toBe(2);
  });

  it("tut ohne hinterlegte Karte gar nichts", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(await syncFeed()).toBeNull();
    // Kein Abruf: Eine gespeicherte Google-Liste gibt ihre Orte nicht heraus,
    // es gäbe also nichts zu holen.
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("holt die hinterlegte Karte und liest sie ein", async () => {
    setFeedUrl("https://example.test/meine-karte.kml");
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ok: true, body: KML }), {
        headers: { "content-type": "application/json" },
      }),
    );
    const r = await syncFeed();
    expect(r?.read).toBe(2);
    expect(getState().reviewQueue).toHaveLength(2);
  });
});
