/**
 * Schätzung der Wegzeit zwischen zwei Zielen — ohne kostenpflichtige Routing-API.
 *
 * Zwei Korrekturen gegenüber einer nackten Luftlinie:
 *
 * 1. **Umwegfaktor.** Reale Wege sind länger als die Luftlinie, weil Straßen und
 *    Gleise nicht gerade verlaufen. In dichten Städten rund 1,25 bis 1,3.
 * 2. **Grundzeit.** Der teure Teil einer kurzen Stadtfahrt ist nicht die Fahrt,
 *    sondern Weg zur Station, Warten und Weg vom Ausgang. Das ist ein fester
 *    Betrag, keine Funktion der Entfernung. Ohne ihn wird jede kurze Etappe
 *    massiv unterschätzt.
 *
 * Kalibriert an bekannten Verbindungen:
 *   Kyoto Hbf → Fushimi Inari   2,8 km  real 15–20 min
 *   Shibuya → Asakusa           8,5 km  real ca. 35 min
 *   Kawaguchiko → Chureito      5,0 km  real ca. 15 min mit Auto
 *   Nara Hbf → Kasuga-Taisha    2,5 km  real ca. 20–25 min mit Bus
 */

/** Wie an diesem Tag zwischen den Zielen gependelt wird. */
export type TravelMode = "city" | "car";

interface Band {
  /** gilt bis zu dieser Luftlinie in km */
  upTo: number;
  /** fester Anteil in Minuten: Zugang, Warten, Parken */
  overheadMin: number;
  /** effektive Reisegeschwindigkeit in km/h */
  speedKmh: number;
  /** Verhältnis realer Weg zu Luftlinie */
  detour: number;
}

/** Stadt: zu Fuß und Nahverkehr, mit spürbarer Grundzeit je Fahrt. */
const CITY: Band[] = [
  { upTo: 1.0, overheadMin: 0, speedKmh: 4.8, detour: 1.3 },
  { upTo: 10, overheadMin: 10, speedKmh: 20, detour: 1.25 },
  { upTo: 40, overheadMin: 12, speedKmh: 35, detour: 1.2 },
  { upTo: Infinity, overheadMin: 15, speedKmh: 60, detour: 1.15 },
];

/** Mietwagentage: kurze Wege zu Fuß, sonst Auto inklusive Parken. */
const CAR: Band[] = [
  { upTo: 0.8, overheadMin: 0, speedKmh: 4.8, detour: 1.3 },
  { upTo: 10, overheadMin: 6, speedKmh: 30, detour: 1.3 },
  { upTo: 50, overheadMin: 6, speedKmh: 50, detour: 1.25 },
  { upTo: Infinity, overheadMin: 8, speedKmh: 65, detour: 1.2 },
];

/**
 * Wegzeit in Minuten, auf fünf Minuten gerundet. Bewusst eher großzügig:
 * ein zu knapp geplanter Tag ist im Urlaub teurer als ein zu vorsichtiger.
 */
export function travelMinutes(km: number, mode: TravelMode = "city"): number {
  if (!Number.isFinite(km) || km <= 0) return 0;
  const bands = mode === "car" ? CAR : CITY;
  const band = bands.find((b) => km <= b.upTo) ?? bands[bands.length - 1];
  const minutes = band.overheadMin + ((km * band.detour) / band.speedKmh) * 60;
  return Math.max(5, Math.round(minutes / 5) * 5);
}

/** Kurzer Text für die Oberfläche, damit die Annahme sichtbar bleibt. */
export const MODE_NOTE: Record<TravelMode, string> = {
  city: "Wege geschätzt für Nahverkehr und zu Fuß, inklusive Umsteigen.",
  car: "Wege geschätzt für den Mietwagen, inklusive Parken.",
};
