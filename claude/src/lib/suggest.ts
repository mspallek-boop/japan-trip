import { formatKm, haversineKm } from "./geo";
import { WALK_LINK_KM } from "./cluster";
import { travelMinutes } from "./travel";
import { sunTimes } from "./sun";
import { dayStats, locationsForDay, type ResolvedLocation } from "./trip";
import type { VariantId } from "../data/itinerary";
import { SEED_LOCATIONS } from "../data/locations";

/* --------------------------------------------------------------------
 * 1) "Heute noch machbar" - offene Orte in der Nähe des heutigen Wegs
 * ------------------------------------------------------------------ */

export interface NearbySuggestion {
  location: ResolvedLocation;
  distanceKm: number;
  /** Besuchsdauer plus grob geschätzter Zusatzweg */
  extraMinutes: number;
  reasons: string[];
  fitsBeforeDark: boolean;
}

export { travelMinutes } from "./travel";

export function nearbySuggestions(
  all: ResolvedLocation[],
  day: number,
  origin: { lat: number; lng: number } | null,
  nowMinutes: number,
  dateIso: string,
  radiusKm = 6,
  limit = 6,
): NearbySuggestion[] {
  if (!origin) return [];
  // Am echten Standort gerechnet: zwischen Osaka und Tokio sind das 17 Minuten.
  const sunset = sunTimes(dateIso, origin.lat, origin.lng).sunset;
  const plannedToday = new Set(locationsForDay(all, day).map((l) => l.id));

  return all
    .filter((l) => l.lat !== null && l.lng !== null)
    .filter((l) => l.state !== "done" && l.state !== "skipped")
    .filter((l) => !l.excluded)
    .map((l) => {
      const distanceKm = haversineKm(origin.lat, origin.lng, l.lat!, l.lng!);
      const way = travelMinutes(distanceKm);
      const extraMinutes = way + l.durationMin;
      const reasons: string[] = [];
      if (plannedToday.has(l.id)) reasons.push("Steht ohnehin auf dem heutigen Plan");
      else reasons.push(`Liegt ${formatKm(distanceKm)} vom aktuellen Punkt`);
      if (l.priority === "must") reasons.push("Als Muss markiert");
      if (l.favorite) reasons.push("Favorit");
      const fitsBeforeDark = nowMinutes + extraMinutes <= sunset + 60;
      if (!fitsBeforeDark && (l.category === "view" || l.category === "nature")) {
        reasons.push("Wird vermutlich zu dunkel");
      }
      return { location: l, distanceKm, extraMinutes, reasons, fitsBeforeDark };
    })
    .filter((s) => s.distanceKm <= radiusKm)
    .sort((a, b) => {
      const rank = (s: NearbySuggestion) =>
        (s.fitsBeforeDark ? 0 : 100) +
        (s.location.priority === "must" ? -20 : 0) +
        s.distanceKm;
      return rank(a) - rank(b);
    })
    .slice(0, limit);
}

/* --------------------------------------------------------------------
 * 2) Tagesvorschlag für neu importierte Orte
 * ------------------------------------------------------------------ */

export interface DaySuggestion {
  day: number | null;
  score: number;
  confidence: "hoch" | "mittel" | "niedrig";
  reasons: string[];
}

export interface SuggestConfig {
  /** Schwelle im dichten Stadtgebiet */
  cityKm: number;
  /** Schwelle im ländlichen Raum */
  ruralKm: number;
  /** ab wie vielen offenen Minuten ein Tag als voll gilt */
  dayBudgetMin: number;
}

export const DEFAULT_SUGGEST_CONFIG: SuggestConfig = {
  cityKm: 2.5,
  ruralKm: 20,
  dayBudgetMin: 8 * 60,
};

const CITY_REGIONS = ["Tokio", "Osaka", "Kyoto", "Nara"];

/**
 * Bewertet für einen neuen Ort die plausibelsten Tage.
 * Bewusst ein Vorschlag - der Ort wird nie automatisch in den Plan geschrieben.
 */
export function suggestDay(
  candidate: { lat: number | null; lng: number | null; region?: string; durationMin?: number },
  all: ResolvedLocation[],
  variantId: VariantId,
  config: SuggestConfig = DEFAULT_SUGGEST_CONFIG,
): DaySuggestion {
  if (candidate.lat === null || candidate.lng === null) {
    return {
      day: null, score: 0, confidence: "niedrig",
      reasons: ["Ohne Koordinate ist keine seriose Tageszuordnung möglich."],
    };
  }
  const isCity = CITY_REGIONS.some((r) => (candidate.region ?? "").startsWith(r));
  const threshold = isCity ? config.cityKm : config.ruralKm;
  const duration = candidate.durationMin ?? 60;

  let best: DaySuggestion = {
    day: null, score: 0, confidence: "niedrig",
    reasons: ["Kein Tag liegt nah genug an diesem Ort."],
  };

  // Alle real belegten Bausteine, inklusive eingetauschter Zusatztage.
  const days = [...new Set(all.map((l) => l.day).filter((d): d is number => d !== null))]
    .sort((a, b) => a - b);

  for (const day of days) {
    const items = locationsForDay(all, day).filter(
      (l): l is ResolvedLocation & { lat: number; lng: number } =>
        l.lat !== null && l.lng !== null,
    );
    if (items.length === 0) continue;

    const distances = items.map((l) =>
      haversineKm(candidate.lat!, candidate.lng!, l.lat, l.lng),
    );
    const nearest = Math.min(...distances);
    if (nearest > threshold * 3) continue;

    const reasons: string[] = [];
    // Nähe (0..50)
    let score = Math.max(0, 50 - (nearest / threshold) * 25);
    reasons.push(
      nearest <= threshold
        ? `${formatKm(nearest)} zum nächsten Tagesziel, innerhalb der ${isCity ? "Stadt" : "Land"}-Schwelle von ${threshold} km`
        : `${formatKm(nearest)} zum nächsten Tagesziel, über der Schwelle von ${threshold} km`,
    );

    /*
     * Fußläufig zu einem bestehenden Ziel ist ein Sonderfall, kein besseres
     * "nah". Wer zweihundert Meter weiter läuft, zahlt keine neue Anfahrt -
     * der Ort kostet dann nur seine Aufenthaltsdauer. Ohne diesen Bonus hat
     * die Rechnung Ziele mitten aus einem Viertel heraus auf einen leereren
     * Tag dreißig Kilometer entfernt geschoben, nur weil dort Luft war.
     */
    const walkable = nearest <= WALK_LINK_KM;
    if (walkable) {
      const neighbour = items[distances.indexOf(nearest)];
      score += 40;
      reasons.push(`Fußläufig zu ${neighbour.name} — keine zusätzliche Anfahrt`);
    }

    // Region passt (0..20)
    const sameRegion = items.some((l) => l.region === candidate.region);
    if (sameRegion) { score += 20; reasons.push("Gleiche Planungsregion"); }

    // Tageslast (-30..+15). Bei einem Fußweg wiegt sie weniger schwer:
    // dort kommt nur der Aufenthalt dazu, nicht der Weg dorthin.
    const stats = dayStats(all, variantId, day);
    const load = stats.openMinutes + stats.transportMinutes + duration;
    const penalty = walkable ? 0.4 : 1;
    if (load > config.dayBudgetMin * 1.25) {
      score -= 30 * penalty;
      reasons.push("Tag wäre danach unrealistisch voll");
    } else if (load > config.dayBudgetMin) {
      score -= 12 * penalty;
      reasons.push("Tag ist bereits gut gefüllt");
    } else {
      score += 15;
      reasons.push("Tag hat noch Luft");
    }

    if (score > best.score) {
      best = {
        day,
        score: Math.round(score),
        confidence: score >= 65 ? "hoch" : score >= 40 ? "mittel" : "niedrig",
        reasons,
      };
    }
  }
  return best;
}

/** Orte, die in der aktiven Variante bewusst nicht eingeplant sind. */
export function excludedLocations(variantId: VariantId) {
  return SEED_LOCATIONS.filter((l) =>
    (variantId === "variant-2" ? l.day2 : l.day3) === null,
  );
}
