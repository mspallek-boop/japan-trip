/**
 * Was sich aus einem Google-Maps-Link herauslesen lässt.
 *
 * Bewusst reine Funktionen ohne Netz und ohne Umgebung: die Serverroute
 * `netlify/functions/maps-list.mts` benutzt sie, und die Tests prüfen sie
 * direkt gegen die Linkformen, die Google tatsächlich ausliefert.
 */

export type LinkKind = "saved-list" | "my-maps" | "place" | "unknown";

/**
 * Zieht Koordinaten aus einer Google-Maps-Ortsurl. Google verwendet mehrere
 * Formate nebeneinander, deshalb werden alle bekannten geprüft.
 * `!3d`/`!4d` ist der eigentliche Ort; `@` ist nur der Kartenmittelpunkt und
 * wird daher erst als Rückfallebene genommen.
 */
export function extractPlace(
  url: string,
): { lat: number; lng: number; name: string | null } | null {
  const patterns = [
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /[?&]ll=(-?\d+\.\d+),(-?\d+\.\d+)/,
    /@(-?\d+\.\d+),(-?\d+\.\d+)/,
  ];
  for (const re of patterns) {
    const m = re.exec(url);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return { lat, lng, name: extractPlaceName(url) };
    }
  }
  return null;
}

/**
 * Der Name aus dem Pfad. Beim Teilen aus der Maps-App ist er oft das Einzige,
 * was der Link über den Ort verrät — dann ist er die Grundlage der Suche.
 */
export function extractPlaceName(url: string): string | null {
  const m = /\/maps\/(?:place|search)\/([^/@?]+)/.exec(url);
  if (!m) return null;
  try {
    const name = decodeURIComponent(m[1]).replace(/\+/g, " ").trim();
    // `/maps/place//data=…` hat einen leeren Namensteil, ebenso reine Koordinaten.
    if (!name || /^-?\d+\.\d+,\s*-?\d+\.\d+$/.test(name)) return null;
    return name;
  } catch {
    return null;
  }
}

export function classifyLink(url: URL): { kind: LinkKind; id: string | null } {
  const full = url.toString();

  // My Maps: /maps/d/... oder ?mid=
  const mid =
    url.searchParams.get("mid") ?? /[?&]mid=([A-Za-z0-9_-]+)/.exec(full)?.[1] ?? null;
  if (mid || /\/maps\/d\//.test(full)) return { kind: "my-maps", id: mid };

  // Gespeicherte Liste: /maps/placelists/list/<id> oder ...!2s<id>...!3e3
  const listId =
    /\/maps\/placelists\/list\/([A-Za-z0-9_-]{20,})/.exec(full)?.[1] ??
    /!2s([A-Za-z0-9_-]{20,})/.exec(full)?.[1] ??
    null;
  if (listId) return { kind: "saved-list", id: listId };

  // Einzelner Ort: /maps/place/..., /maps/search/... oder eine URL mit Koordinaten
  if (/\/maps\/(?:place|search)\//.test(full) || extractPlace(full)) {
    return { kind: "place", id: null };
  }

  return { kind: "unknown", id: null };
}
