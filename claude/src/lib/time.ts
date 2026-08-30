import { TRIP_DAYS, TRIP_START, TRIP_TZ } from "../data/itinerary";

/** Aktuelles Datum in Asia/Tokyo als ISO-Tag, unabhängig von der Gerätezeitzone. */
export function tokyoToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TRIP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Aktuelle Uhrzeit in Asia/Tokyo als Minuten seit Mitternacht. */
export function tokyoMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TRIP_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

export function dayDiff(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10));
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

export type TripPhase = "before" | "during" | "after";

export interface TripPosition {
  phase: TripPhase;
  /** 1..17 während der Reise, sonst der nächstliegende sinnvolle Tag */
  day: number;
  /** Tage bis zum Reisebeginn, nur in phase "before" */
  daysUntil: number;
  today: string;
}

export function tripPosition(now: Date = new Date()): TripPosition {
  const today = tokyoToday(now);
  const offset = dayDiff(TRIP_START, today);
  const total = TRIP_DAYS;
  if (offset < 0) return { phase: "before", day: 1, daysUntil: -offset, today };
  if (offset >= total) return { phase: "after", day: total, daysUntil: 0, today };
  return { phase: "during", day: offset + 1, daysUntil: 0, today };
}

const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const MONTHS = [
  "Januar","Februar","März","April","Mai","Juni",
  "Juli","August","September","Oktober","November","Dezember",
];

export function formatDate(iso: string, style: "long" | "short" = "long"): string {
  const d = new Date(`${iso}T12:00:00Z`);
  const wd = WEEKDAYS[d.getUTCDay()];
  const day = d.getUTCDate();
  if (style === "short") return `${wd} ${day}.${d.getUTCMonth() + 1}.`;
  return `${wd}, ${day}. ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/**
 * Reagiert live auf den Tageswechsel in Tokio und auf die Rückkehr in den
 * Vordergrund. Ohne das würde die App nach einer Nacht im Hintergrund
 * weiterhin den gestrigen Tag zeigen.
 */
export function subscribeToTokyoDay(onChange: () => void): () => void {
  let current = tokyoToday();

  const check = () => {
    const next = tokyoToday();
    if (next !== current) {
      current = next;
      onChange();
    }
  };

  // Jede Minute reicht: der Wechsel ist ein Tagesereignis, kein Sekundentakt.
  const timer = window.setInterval(check, 60_000);
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);

  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}
