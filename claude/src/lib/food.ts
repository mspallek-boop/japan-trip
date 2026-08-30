import {
  FOOD_PLANS, FOOD_SPOTS, LIST_FOOD_META, RESEARCH_CHECKPOINT,
  type DayFoodPlan, type FoodSpot, type MealType,
} from "../data/food";
import { SEED_LOCATIONS } from "../data/locations";
import type { VariantId } from "../data/itinerary";

const BY_ID = new Map(FOOD_SPOTS.map((s) => [s.id, s]));
const LOC_BY_ID = new Map(SEED_LOCATIONS.map((l) => [l.id, l]));

/** Auflösung einer Food-ID: `loc-###` kommt aus der Ursprungsliste, `food-###` ist Recherche. */
export function resolveFoodSpot(id: string): FoodSpot | null {
  const research = BY_ID.get(id);
  if (research) return research;

  const loc = LOC_BY_ID.get(id);
  if (!loc) return null;
  const meta = LIST_FOOD_META[id];
  return {
    id,
    locationId: id,
    source: "google-maps-list",
    // Ein gespeicherter Pin ist kein Qualitätsbeleg und wird daher nie
    // automatisch zum Anker - die Rolle steuert allein der Tagesplan.
    role: "fallback",
    name: loc.name,
    cityOrArea: loc.region,
    mealTypes: meta?.mealTypes ?? ["lunch"],
    specialty: meta?.specialty ?? [],
    lat: loc.lat,
    lng: loc.lng,
    reservation: meta?.reservation ?? "unknown",
    openingHoursNote: meta?.note,
    verificationState: "list-origin",
  };
}

export interface ResolvedFoodPlan {
  day: number;
  anchors: FoodSpot[];
  backups: FoodSpot[];
  notes: string[];
  fallback: string;
  /** true, wenn kein Anker und kein Backup auflösbar war */
  fallbackOnly: boolean;
}

export function foodPlanForDay(variantId: VariantId, day: number): ResolvedFoodPlan | null {
  const plan: DayFoodPlan | undefined = FOOD_PLANS[variantId].find((p) => p.day === day);
  if (!plan) return null;
  const anchors = plan.anchorIds.map(resolveFoodSpot).filter((s): s is FoodSpot => s !== null);
  const backups = plan.backupIds.map(resolveFoodSpot).filter((s): s is FoodSpot => s !== null);
  return {
    day, anchors, backups, notes: plan.notes, fallback: plan.fallback,
    fallbackOnly: anchors.length === 0 && backups.length === 0,
  };
}

/** Food-Spots eines Tages für die Kartendarstellung, nur mit Koordinate. */
export function foodPointsForDay(variantId: VariantId, day: number) {
  const plan = foodPlanForDay(variantId, day);
  if (!plan) return [];
  return [...plan.anchors.map((s) => ({ spot: s, role: "anchor" as const })),
          ...plan.backups.map((s) => ({ spot: s, role: "backup" as const }))]
    .filter((e) => e.spot.lat !== null && e.spot.lng !== null);
}

export function priceLabel(level?: 1 | 2 | 3 | 4): string {
  if (!level) return "Preis unbekannt";
  return "¥".repeat(level);
}

export const RESERVATION_LABEL: Record<FoodSpot["reservation"], string> = {
  required: "Reservierung nötig",
  recommended: "Reservierung empfohlen",
  "not-needed": "Ohne Reservierung",
  unknown: "Reservierung unklar",
};

/**
 * Zeitfenster-Heuristik: Ordnet einen Spot der wahrscheinlichsten Tagesphase zu.
 * Bewusst nur eine Planungshilfe, keine Öffnungszeit-Aussage.
 */
export function mealWindow(meal: MealType): { label: string; from: number; to: number } {
  switch (meal) {
    case "breakfast": return { label: "07:00-10:00", from: 420, to: 600 };
    case "cafe": return { label: "10:00-16:00", from: 600, to: 960 };
    case "lunch": return { label: "11:30-14:30", from: 690, to: 870 };
    case "snack": return { label: "flexibel", from: 600, to: 1200 };
    case "takeaway": return { label: "flexibel", from: 480, to: 1200 };
    case "dinner": return { label: "17:30-21:00", from: 1050, to: 1260 };
  }
}

export function primaryMeal(spot: FoodSpot): MealType {
  const order: MealType[] = ["breakfast", "cafe", "lunch", "snack", "takeaway", "dinner"];
  return order.find((m) => spot.mealTypes.includes(m)) ?? "lunch";
}

export { RESEARCH_CHECKPOINT };
