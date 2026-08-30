import { z } from "zod";

export const categorySchema = z.enum([
  "temple","nature","museum","food","view","shopping","transport","stay",
]);

export const seedLocationSchema = z.object({
  id: z.string().regex(/^loc-\d{3}$/),
  order: z.number().int().positive(),
  region: z.string().min(1),
  name: z.string().min(1),
  short: z.string().optional(),
  category: categorySchema,
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  precision: z.enum(["exact", "known", "area"]).nullable(),
  day2: z.number().int().min(1).max(17).nullable(),
  day3: z.number().int().min(1).max(17).nullable(),
  priority: z.enum(["must", "high", "normal", "optional"]),
  durationMin: z.number().int().min(0),
  hint: z.string().optional(),
});

export const transportModeSchema = z.enum([
  "shinkansen","limited-express","regional-rail","metro","car","ferry","walk","airport",
]);

export const transportSegmentSchema = z.object({
  id: z.string(),
  variantId: z.enum(["variant-2", "variant-3"]),
  /** 1..17 = Grundbausteine, 100+ = Zusatzbausteine (siehe EXTRA_BLOCKS) */
  day: z.number().int().min(1).max(299),
  mode: transportModeSchema,
  from: z.string().min(1),
  to: z.string().min(1),
  plannedStart: z.string().optional(),
  durationMin: z.number().int().positive().optional(),
  reservationRequired: z.boolean(),
  bookingState: z.enum(["open", "planned", "booked", "not-needed"]),
  notes: z.array(z.string()),
  conditional: z.boolean().optional(),
});

export const dayPlanSchema = z.object({
  day: z.number().int().min(1).max(299),
  title: z.string().min(1),
  subtitle: z.string(),
  region: z.string().min(1),
  overnight: z.string().nullable(),
  stress: z.number().int().min(1).max(5),
  notes: z.array(z.string()),
});

export const progressStateSchema = z.enum(["planned", "next", "done", "skipped"]);

export const userProgressSchema = z.object({
  locationId: z.string(),
  state: progressStateSchema,
  completedAt: z.string().optional(),
  note: z.string().optional(),
  /** manuell gesetzte Tageszuordnung, schlägt jeden Sync */
  lockedDay: z.number().int().min(1).max(299).nullable().optional(),
  favorite: z.boolean().optional(),
  /** eigene Aufenthaltsdauer, überschreibt Seed und Schätzung */
  durationMin: z.number().int().min(0).max(1440).optional(),
  /** eigene Wichtigkeit, steuert was zuerst in den Tag geplant wird */
  priority: z.enum(["must", "high", "normal", "optional"]).optional(),
  /** eigener Anzeigename; der Originalname bleibt für die Kartensuche erhalten */
  customName: z.string().min(1).max(80).optional(),
  /** Herkunft der Dauer, damit Schätzungen erkennbar bleiben */
  durationSource: z.enum(["seed", "ai", "manual"]).optional(),
});

/**
 * Selbst hinzugefügte Orte. Sie sind bewusst getrennt vom Seed: die 138 Orte der
 * Google-Liste bleiben unangetastet, eigene Ergänzungen bekommen `usr-`-IDs und
 * laufen ansonsten durch dieselbe Tages- und Machbarkeitsrechnung.
 */
export const customLocationSchema = z.object({
  id: z.string().regex(/^usr-/),
  name: z.string().min(1),
  region: z.string().min(1),
  category: categorySchema,
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  durationMin: z.number().int().min(0).max(1440),
  priority: z.enum(["must", "high", "normal", "optional"]),
  /** Tagesbaustein, auf den der Ort gelegt wurde */
  day: z.number().int().min(1).max(299).nullable(),
  addedAt: z.string(),
  source: z.enum(["manual", "import", "review"]),
  hint: z.string().optional(),
});

export type CustomLocation = z.infer<typeof customLocationSchema>;

export const userStateSchema = z.object({
  version: z.number().int(),
  variantId: z.enum(["variant-2", "variant-3"]),
  progress: z.record(z.string(), userProgressSchema),
  bookings: z.record(z.string(), z.boolean()),
  reviewQueue: z.array(z.object({
    id: z.string(),
    name: z.string(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    region: z.string(),
    source: z.string(),
    importedAt: z.string(),
    suggestedDay: z.number().nullable(),
    score: z.number(),
    confidence: z.enum(["hoch", "mittel", "niedrig"]),
    reasons: z.array(z.string()),
    decision: z.enum(["pending", "accepted", "optional", "ignored"]),
    /** KI-Schätzung für die Tagesrechnung, erst nach Übernahme wirksam */
    estimate: z.object({
      durationMin: z.number().int().min(0).max(600),
      category: z.string(),
      priority: z.enum(["must", "high", "normal", "optional"]),
      reason: z.string(),
    }).optional(),
  })),
  syncLog: z.array(z.object({
    at: z.string(),
    source: z.string(),
    status: z.enum(["ok", "error", "empty"]),
    message: z.string(),
    added: z.number(),
    changed: z.number(),
    removedUpstream: z.number(),
  })),
  arrivalTime: z.string().nullable(),
  /** Zuletzt gesehener Zustand der geteilten Liste */
  listStatus: z.object({
    count: z.number().nullable(),
    updatedAt: z.string().nullable(),
    checkedAt: z.string(),
    /** Stand, den der Nutzer zuletzt bewusst übernommen hat */
    acknowledgedCount: z.number().nullable(),
  }).nullable().default(null),
  /** Einmal hinterlegte My-Maps-KML-URL für Ein-Klick-Aktualisierung */
  feedUrl: z.string().nullable().default(null),
  /** Eigene Orte, zusätzlich zu den 138 aus der Liste */
  customLocations: z.array(customLocationSchema).default([]),
  /** Interaktiv gestrichener Tagesbaustein je Variante (Altfeld, weiterhin gelesen) */
  droppedDay: z.record(z.enum(["variant-2", "variant-3"]), z.number().int().min(1).max(17))
    .default({}),
  /**
   * Tagestausch je Variante: gestrichene Bausteine und die dafür gewonnenen
   * Zusatztage. Ersetzt `droppedDay`; alte Zustände werden daraus abgeleitet.
   */
  dayTrade: z.record(
    z.enum(["variant-2", "variant-3"]),
    z.object({
      dropped: z.array(z.number().int().min(1).max(299)),
      added: z.array(z.number().int().min(1).max(299)),
    }),
  ).default({}),
  /**
   * Von Hand festgelegte Reihenfolge je Tagesbaustein (Liste von Ort-IDs).
   * Gesetzt durch Ziehen oder das Anwenden eines KI-Vorschlags; solange sie
   * steht, gewinnt sie über die automatische Sortierung. Fehlt sie, plant die
   * App den Tag selbst.
   */
  dayOrder: z.record(z.string(), z.array(z.string())).optional(),
  /**
   * Eigene Losgeh-Zeit je Tagesbaustein ("HH:MM"). Verschiebt den Beginn des
   * Tagesfensters — statt der Standard-9-Uhr rechnet die App ab dieser Uhrzeit.
   * Fehlt sie, gilt der Standard (bzw. am Ankunftstag die Zeit nach der Landung).
   */
  dayStart: z.record(z.string(), z.string().regex(/^\d{1,2}:\d{2}$/)).optional(),
  /**
   * Eingetragene Pausen je Tagesbaustein. Jede Pause hängt hinter einem Ziel
   * (`afterId`) und kostet `min` Minuten. Sie verschiebt alle folgenden Zeiten
   * und geht als belegte Zeit in die Tagesrechnung ein.
   */
  dayBreaks: z.record(
    z.string(),
    z.array(z.object({
      afterId: z.string(),
      min: z.number().int().min(5).max(240),
    })),
  ).optional(),
});

export type DayTradeState = z.infer<typeof userStateSchema>["dayTrade"];
export type UserProgress = z.infer<typeof userProgressSchema>;
export type UserState = z.infer<typeof userStateSchema>;
export type ReviewItem = UserState["reviewQueue"][number];
export type SyncLogEntry = UserState["syncLog"][number];
