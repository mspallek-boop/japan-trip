import { describe, expect, it } from "vitest";
import { classifyLink, extractPlace, extractPlaceName } from "../lib/mapslink";
import { sanitizeRouteTips } from "../lib/routeTips";

describe("Google-Maps-Links lesen", () => {
  it("nimmt die echte Ortskoordinate, nicht den Kartenmittelpunkt", () => {
    const url =
      "https://www.google.com/maps/place/Fushimi+Inari/@34.9700,135.7600,17z/" +
      "data=!4m6!3m5!1s0x6001!8m2!3d34.9671!4d135.7727";
    expect(extractPlace(url)).toMatchObject({ lat: 34.9671, lng: 135.7727 });
  });

  it("fällt auf den Kartenmittelpunkt zurück, wenn nichts Besseres da ist", () => {
    expect(extractPlace("https://www.google.com/maps/@35.6586,139.7454,17z"))
      .toMatchObject({ lat: 35.6586, lng: 139.7454 });
  });

  /*
   * Der eigentliche Fehlerfall: So sieht ein aus der Maps-App geteilter Ort nach
   * dem Auflösen des Kurzlinks häufig aus. Keine Koordinate, nur der Name.
   */
  it("liefert für einen App-Teilen-Link keine Koordinate, aber den Namen", () => {
    const shared =
      "https://www.google.com/maps/place/%E6%B8%85%E6%B0%B4%E5%AF%BA/" +
      "data=!4m2!3m1!1s0x6001088a1b1c1d1e:0x2f3e4d5c6b7a8990?utm_campaign=share";
    expect(extractPlace(shared)).toBeNull();
    expect(extractPlaceName(shared)).toBe("清水寺");
  });

  it("liest auch aus einem Suchlink einen Namen", () => {
    expect(extractPlaceName("https://www.google.com/maps/search/Nishiki+Market"))
      .toBe("Nishiki Market");
  });

  it("ordnet Listen-, My-Maps- und Ortslinks richtig ein", () => {
    const kind = (u: string) => classifyLink(new URL(u)).kind;
    expect(kind("https://www.google.com/maps/placelists/list/1TiHnQI2x_UWQLb2cv9Z869tQxVfVQ"))
      .toBe("saved-list");
    expect(kind("https://www.google.com/maps/d/viewer?mid=1AbCdEf")).toBe("my-maps");
    expect(kind("https://www.google.com/maps/place/%E6%B8%85%E6%B0%B4%E5%AF%BA/data=!4m2"))
      .toBe("place");
    expect(kind("https://www.google.com/maps/search/Nishiki")).toBe("place");
    expect(kind("https://www.google.com/maps/contrib/12345")).toBe("unknown");
  });

  it("hält einen leeren Namensteil und reine Koordinaten für keinen Namen", () => {
    expect(extractPlaceName("https://www.google.com/maps/place//data=!4m2!3m1!1s0x60")).toBeNull();
    expect(extractPlaceName("https://www.google.com/maps/place/34.9671,135.7727")).toBeNull();
    expect(extractPlaceName("https://www.google.com/maps/placelists/list/abc")).toBeNull();
  });
});

describe("KI-Routenhinweise entschärfen", () => {
  const bounds = { droppable: [4], extras: [101], dayNumbers: [4, 15] };

  it("übernimmt nur Baustein-Nummern, die es wirklich gibt", () => {
    const [tip] = sanitizeRouteTips(
      { tips: [{ kind: "day-change", text: "Nara hat zu viel Zeit, Tokio zu wenig.", dropBlock: 4, addBlock: 101, days: [4, 15] }] },
      bounds,
    );
    expect(tip).toMatchObject({ dropBlock: 4, addBlock: 101, days: [4, 15] });
  });

  it("wirft erfundene Nummern weg, statt einen falschen Knopf anzubieten", () => {
    const [tip] = sanitizeRouteTips(
      { tips: [{ kind: "day-change", text: "Streich einfach Tag 7 und häng ihn an Kyoto.", dropBlock: 7, addBlock: 999, days: [99] }] },
      bounds,
    );
    expect(tip.dropBlock).toBeNull();
    expect(tip.addBlock).toBeNull();
    expect(tip.days).toEqual([]);
    expect(tip.text.length).toBeGreaterThan(0);
  });

  it("stellt anwendbare Hinweise vor bloße Beobachtungen", () => {
    const tips = sanitizeRouteTips(
      { tips: [
        { kind: "warning", text: "Tag 4 ist nur ein Spaziergang." },
        { kind: "day-change", text: "Nara raus, Tokio rein.", dropBlock: 4, addBlock: 101 },
      ] },
      bounds,
    );
    expect(tips[0].dropBlock).toBe(4);
    expect(tips[1].dropBlock).toBeNull();
  });

  it("verwirft Müll und deckelt die Menge", () => {
    expect(sanitizeRouteTips({ tips: [{ kind: "day-change", text: "zu kurz" }] }, bounds)).toHaveLength(0);
    expect(sanitizeRouteTips({}, bounds)).toHaveLength(0);
    expect(sanitizeRouteTips(null, bounds)).toHaveLength(0);
    const many = { tips: Array.from({ length: 9 }, () => ({ kind: "balance", text: "Ein ausreichend langer Hinweis." })) };
    expect(sanitizeRouteTips(many, bounds)).toHaveLength(4);
  });
});
