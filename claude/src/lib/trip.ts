import { SEED_LOCATIONS, type SeedLocation } from "../data/locations";
import { VARIANTS, type TransportSegment, type VariantId } from "../data/itinerary";
import { buildPlan, resolveBlock, type EffectivePlan } from "./plan";
import type { UserState } from "./schema";
import { haversineKm } from "./geo";

export interface ResolvedLocation extends SeedLocation {
  /** Originalname aus der Liste; für Karten-/Suchlinks, auch nach Umbenennung */
  sourceName: string;
  /** Tagesbaustein in der aktiven Variante inkl. manuellem Lock und Streichung */
  day: number | null;
  locked: boolean;
  state: "planned" | "next" | "done" | "skipped";
  note?: string;
  favorite: boolean;
  /** in dieser Variante grundsätzlich nicht eingeplant */
  excluded: boolean;
  /** entfällt, weil der zugehörige Tag in der Roadmap gestrichen wurde */
  droppedWithDay: boolean;
  /** woher die Aufenthaltsdauer stammt */
  durationSource: "seed" | "ai" | "manual";
}

export function variantDay(loc: SeedLocation, variantId: VariantId): number | null {
  return variantId === "variant-2" ? loc.day2 : loc.day3;
}

export function resolveLocations(app: UserState, plan?: EffectivePlan): ResolvedLocation[] {
  const p0 = plan ?? buildPlan(app.variantId, app.droppedDay[app.variantId] ?? null);

  // Eigene Orte werden in dieselbe Form gebracht und danach gleich behandelt.
  const custom: SeedLocation[] = app.customLocations.map((c, i) => ({
    id: c.id,
    order: SEED_LOCATIONS.length + i + 1,
    region: c.region,
    name: c.name,
    category: c.category,
    lat: c.lat,
    lng: c.lng,
    precision: c.lat === null ? null : "known",
    // Eigene Orte gelten in beiden Varianten gleich.
    day2: c.day,
    day3: c.day,
    priority: c.priority,
    durationMin: c.durationMin,
    hint: c.hint,
  }));

  return [...SEED_LOCATIONS, ...custom].map((loc) => {
    const p = app.progress[loc.id];
    const seedDay = variantDay(loc, app.variantId);
    // Gestrichener Tag: Orte wandern auf das Fold-Ziel oder entfallen sichtbar.
    const planned = resolveBlock(p0, seedDay);
    const locked = typeof p?.lockedDay === "number";
    return {
      ...loc,
      // Eigener Anzeigename schlägt das Original; das Original bleibt als
      // `sourceName` erhalten, damit die Google-Suche weiter den echten Ort trifft.
      name: p?.customName ?? loc.name,
      sourceName: loc.name,
      day: locked ? p!.lockedDay! : planned,
      locked,
      state: p?.state ?? "planned",
      note: p?.note,
      favorite: p?.favorite ?? false,
      excluded: planned === null && !locked,
      droppedWithDay: !locked && seedDay !== null && planned === null,
      // Eigene Werte schlagen den Seed. Die Tagesrechnung nutzt genau diese.
      durationMin: p?.durationMin ?? loc.durationMin,
      priority: p?.priority ?? loc.priority,
      durationSource: p?.durationSource ?? "seed",
    };
  });
}

export function locationsForDay(all: ResolvedLocation[], day: number): ResolvedLocation[] {
  const order = { must: 0, high: 1, normal: 2, optional: 3 } as const;
  return all
    .filter((l) => l.day === day)
    .sort((a, b) => order[a.priority] - order[b.priority] || a.order - b.order);
}

export function segmentsForDay(variantId: VariantId, day: number): TransportSegment[] {
  return VARIANTS[variantId].segments.filter((s) => s.day === day);
}

export interface DayStats {
  total: number;
  done: number;
  skipped: number;
  open: number;
  /** geplante Besuchsminuten der noch offenen Ziele */
  openMinutes: number;
  transportMinutes: number;
}

export function dayStats(
  all: ResolvedLocation[], variantId: VariantId, day: number,
): DayStats {
  const items = locationsForDay(all, day);
  const done = items.filter((l) => l.state === "done").length;
  const skipped = items.filter((l) => l.state === "skipped").length;
  const open = items.filter((l) => l.state !== "done" && l.state !== "skipped");
  return {
    total: items.length,
    done,
    skipped,
    open: open.length,
    openMinutes: open.reduce((s, l) => s + l.durationMin, 0),
    transportMinutes: segmentsForDay(variantId, day).reduce(
      (s, seg) => s + (seg.durationMin ?? 0), 0,
    ),
  };
}

/** Geografischer Schwerpunkt eines Tages, für Kartenzoom und Nähe-Logik. */
export function dayCenter(
  all: ResolvedLocation[], day: number,
): { lat: number; lng: number } | null {
  const pts = locationsForDay(all, day).filter(
    (l): l is ResolvedLocation & { lat: number; lng: number } => l.lat !== null && l.lng !== null,
  );
  if (pts.length === 0) return null;
  return {
    lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length,
    lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length,
  };
}

export function distanceBetween(
  a: { lat: number | null; lng: number | null },
  b: { lat: number | null; lng: number | null },
): number | null {
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return null;
  return haversineKm(a.lat, a.lng, b.lat, b.lng);
}

/**
 * Ein Name, der selbst nur eine Koordinate ist (z. B. `34°59'41.2"N 135°…`).
 * Dahinter steckt kein Geschäft, das Google finden könnte — hier ist der Punkt
 * die einzige Wahrheit.
 */
export function isCoordinateName(name: string): boolean {
  return /\d{1,3}\s*°/.test(name);
}

/**
 * Suchbegriff für Google Maps. Für echte Orte wird nach dem **Namen** gesucht,
 * nicht nach der gespeicherten Koordinate: Viele Food- und `known`-Punkte sind
 * bewusst grob (auf 5 Nachkommastellen geraten), und `query=lat,lng` setzt den
 * Pin exakt auf diesen falschen Punkt statt auf das Lokal. Ein Name plus Region
 * lässt Google den tatsächlichen Ort auflösen. Nur reine Koordinaten-Namen
 * fallen auf lat/lng zurück — dort gibt es kein Geschäft aufzulösen.
 */
/** Karten-Ziel: reicht für Seed- wie für aufgelöste (umbenannte) Orte. */
type MapsTarget = Pick<SeedLocation, "name" | "region" | "lat" | "lng"> & {
  /** Originalname, falls der Ort umbenannt wurde */
  sourceName?: string;
};

export function mapsQuery(loc: MapsTarget): string {
  // Nach dem Originalnamen suchen — ein selbst vergebener Name findet in Google nichts.
  const searchName = loc.sourceName ?? loc.name;
  if (!isCoordinateName(searchName)) return namedQuery(searchName, loc.region);
  if (loc.lat !== null && loc.lng !== null) return `${loc.lat},${loc.lng}`;
  return searchName;
}

/** Name plus grobe Region als Suchbegriff — genug, um den Ort eindeutig zu treffen. */
export function namedQuery(name: string, region?: string): string {
  if (isCoordinateName(name)) return name;
  const area = region ? ` ${region.split("/")[0].trim()}` : "";
  return `${name}${area}`;
}

export function googleMapsUrl(loc: MapsTarget): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery(loc))}`;
}

/** Für benannte Orte (z. B. Food-Spots), die immer ein echtes Geschäft sind. */
export function namedMapsUrl(name: string, region?: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(namedQuery(name, region))}`;
}

export function googleDirectionsUrl(loc: MapsTarget): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapsQuery(loc))}&travelmode=transit`;
}

export const CATEGORY_LABEL: Record<SeedLocation["category"], string> = {
  temple: "Tempel / Schrein",
  nature: "Natur",
  museum: "Museum / Architektur",
  food: "Essen",
  view: "Aussicht / Fotopunkt",
  shopping: "Shopping",
  transport: "Transport",
  stay: "Hotel / Logistik",
};

export const CATEGORY_GLYPH: Record<SeedLocation["category"], string> = {
  temple: "⛩",
  nature: "▲",
  museum: "◫",
  food: "●",
  view: "◎",
  shopping: "◇",
  transport: "≡",
  stay: "■",
};

export const MODE_LABEL: Record<TransportSegment["mode"], string> = {
  shinkansen: "Shinkansen",
  "limited-express": "Limited Express",
  "regional-rail": "Regionalbahn",
  metro: "Metro / Nahverkehr",
  car: "Mietwagen",
  ferry: "Fähre",
  walk: "Zu Fuß",
  airport: "Flughafen-Transfer",
};
