import { CATEGORY_LABEL, resolveLocations } from "./trip";
import { getState } from "./store";

/**
 * Exportiert den aktuellen Ortsbestand als KML.
 *
 * Zweck: einmalig eine Google-My-Maps-Karte damit befüllen. Ab dann liefert
 * deren KML-Link die Inhalte automatisch — der Weg, den eine gespeicherte
 * Merkliste nicht anbietet.
 */
/** Alles, was einen Punkt auf der Karte hat: Liste plus eigene Ergänzungen. */
function exportable() {
  return resolveLocations(getState()).filter((l) => l.lat !== null && l.lng !== null);
}

export function buildKml(): string {
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const placemarks = exportable()
    .map((l) => {
      const desc = [
        l.id,
        l.region,
        CATEGORY_LABEL[l.category],
        l.hint ?? "",
      ].filter(Boolean).join(" · ");
      return [
        "    <Placemark>",
        `      <name>${esc(l.name)}</name>`,
        `      <description>${esc(desc)}</description>`,
        `      <Point><coordinates>${l.lng},${l.lat},0</coordinates></Point>`,
        "    </Placemark>",
      ].join("\n");
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    "  <Document>",
    "    <name>Japan 2026</name>",
    "    <description>Export aus dem Japan Roadmap Companion</description>",
    placemarks,
    "  </Document>",
    "</kml>",
  ].join("\n");
}

/** Anzahl der Orte, die im Export landen (die ohne Koordinate fehlen). */
export function kmlPlaceCount(): number {
  return exportable().length;
}

/** Bietet den Export als Datei an. Auf iOS landet sie in "Dateien". */
export function downloadKml(): void {
  const blob = new Blob([buildKml()], {
    type: "application/vnd.google-earth.kml+xml",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "japan-2026.kml";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Erst nach dem Klick freigeben, sonst bricht der Download in Safari ab.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
