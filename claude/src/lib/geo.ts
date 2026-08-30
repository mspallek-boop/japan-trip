/** Erdradius in km. */
const R = 6371;

export function haversineKm(
  aLat: number, aLng: number, bLat: number, bLng: number,
): number {
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) *
      Math.cos((bLat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Web-Mercator-Projektion. Liefert normalisierte Werte, y wächst nach Süden. */
export function mercator(lat: number, lng: number): { x: number; y: number } {
  const clamped = Math.max(-85.05, Math.min(85.05, lat));
  const rad = (clamped * Math.PI) / 180;
  return {
    x: (lng + 180) / 360,
    y: (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2,
  };
}

export interface Bounds { minLat: number; maxLat: number; minLng: number; maxLng: number }

/** Erzeugt eine Projektionsfunktion, die Bounds auf eine SVG-Fläche abbildet. */
export function projector(bounds: Bounds, width: number, height: number, pad = 0) {
  const tl = mercator(bounds.maxLat, bounds.minLng);
  const br = mercator(bounds.minLat, bounds.maxLng);
  const spanX = br.x - tl.x;
  const spanY = br.y - tl.y;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  // gleiche Skalierung für x und y, damit die Geometrie nicht verzerrt
  const scale = Math.min(innerW / spanX, innerH / spanY);
  const offsetX = pad + (innerW - spanX * scale) / 2;
  const offsetY = pad + (innerH - spanY * scale) / 2;
  return (lat: number, lng: number) => {
    const p = mercator(lat, lng);
    return {
      x: offsetX + (p.x - tl.x) * scale,
      y: offsetY + (p.y - tl.y) * scale,
    };
  };
}

export function boundsOf(
  points: Array<{ lat: number; lng: number }>,
  paddingDeg = 0.02,
): Bounds {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return {
    minLat: Math.min(...lats) - paddingDeg,
    maxLat: Math.max(...lats) + paddingDeg,
    minLng: Math.min(...lngs) - paddingDeg,
    maxLng: Math.max(...lngs) + paddingDeg,
  };
}

/** "34°59'41.2\"N 135°47'03.7\"E" -> {lat, lng}. Sonst null. */
export function parseDms(text: string): { lat: number; lng: number } | null {
  const re = /(\d+)°(\d+)'([\d.]+)"([NS])\s+(\d+)°(\d+)'([\d.]+)"([EW])/;
  const m = re.exec(text);
  if (!m) return null;
  const lat = (+m[1] + +m[2] / 60 + +m[3] / 3600) * (m[4] === "S" ? -1 : 1);
  const lng = (+m[5] + +m[6] / 60 + +m[7] / 3600) * (m[8] === "W" ? -1 : 1);
  return { lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}
