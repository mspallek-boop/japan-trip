import { useSyncExternalStore } from "react";
import { DEFAULT_VARIANT, FLIGHTS, type VariantId } from "../data/itinerary";
import { dayKey } from "./dayfit";
import {
  userStateSchema,
  type CustomLocation, type ReviewItem, type SyncLogEntry, type UserState,
} from "./schema";

const KEY = "japan-companion-state-v1";
const STATE_VERSION = 1;

function empty(): UserState {
  return {
    version: STATE_VERSION,
    variantId: DEFAULT_VARIANT,
    progress: {},
    bookings: {},
    reviewQueue: [],
    syncLog: [],
    arrivalTime: FLIGHTS.outbound.arriveTime,
    droppedDay: {},
    dayTrade: {},
    listStatus: null,
    feedUrl: null,
    customLocations: [],
    dayOrder: {},
    dayStart: {},
    dayBreaks: {},
  };
}

/**
 * Hebt Reihenfolgen aus früheren Versionen auf variantenspezifische Schlüssel.
 *
 * Früher stand die Handreihenfolge unter der reinen Bausteinnummer ("6"). Die
 * ist aber in Variante 2 ein Nara-Tag und in Variante 3 ein Kyoto-Tag. Der Wert
 * wird deshalb einmalig der Variante zugeschrieben, unter der er entstanden ist
 * — das ist die im Zustand gespeicherte — und der alte Schlüssel entfernt.
 */
export function migrateDayOrder(s: UserState): UserState {
  const o = s.dayOrder;
  if (!o) return s;
  const legacy = Object.keys(o).filter((k) => /^\d+$/.test(k));
  if (legacy.length === 0) return s;
  const next = { ...o };
  for (const k of legacy) {
    const target = dayKey(s.variantId, Number(k));
    // Ein bereits vorhandener neuer Schlüssel gewinnt.
    if (next[target] === undefined) next[target] = next[k];
    delete next[k];
  }
  return { ...s, dayOrder: next };
}

function load(): UserState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = userStateSchema.safeParse(JSON.parse(raw));
    // Defektes oder älteres Format: Nutzerdaten nie hart verwerfen,
    // sondern soweit möglich retten.
    if (!parsed.success) {
      const loose = JSON.parse(raw) as Partial<UserState>;
      return migrateDayOrder({ ...empty(), ...loose, version: STATE_VERSION });
    }
    return migrateDayOrder(parsed.data);
  } catch {
    return empty();
  }
}

let state: UserState = typeof localStorage === "undefined" ? empty() : load();
const listeners = new Set<() => void>();

function commit(next: UserState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Speicher voll oder blockiert: App bleibt in dieser Sitzung nutzbar. */
  }
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * Übernimmt einen von außen (Cloud) empfangenen Zustand. Wird streng geprüft;
 * ein defekter Fremdstand darf die App nicht kippen, deshalb dieselbe milde
 * Rettung wie beim Laden. Gibt zurück, ob wirklich übernommen wurde.
 */
export function importState(raw: unknown): boolean {
  const parsed = userStateSchema.safeParse(raw);
  if (parsed.success) {
    commit(migrateDayOrder(parsed.data));
    return true;
  }
  if (raw && typeof raw === "object") {
    // Die milde Rettung darf keine kaputten Container durchlassen: ein
    // `progress: null` aus einem fremden Schreiber würde sonst jeden Lesezugriff
    // `app.progress[id]` in der ganzen App zum Absturz bringen.
    const loose = raw as Partial<UserState>;
    const obj = <T,>(v: unknown, fallback: T): T =>
      v && typeof v === "object" && !Array.isArray(v) ? (v as T) : fallback;
    const arr = <T,>(v: unknown, fallback: T[]): T[] => (Array.isArray(v) ? (v as T[]) : fallback);
    const base = empty();
    commit(migrateDayOrder({
      ...base,
      ...loose,
      version: STATE_VERSION,
      progress: obj(loose.progress, base.progress),
      bookings: obj(loose.bookings, base.bookings),
      dayTrade: obj(loose.dayTrade, base.dayTrade),
      droppedDay: obj(loose.droppedDay, base.droppedDay),
      dayOrder: obj(loose.dayOrder, base.dayOrder),
      dayStart: obj(loose.dayStart, base.dayStart),
      dayBreaks: obj(loose.dayBreaks, base.dayBreaks),
      reviewQueue: arr(loose.reviewQueue, base.reviewQueue),
      syncLog: arr(loose.syncLog, base.syncLog),
      customLocations: arr(loose.customLocations, base.customLocations),
    }));
    return true;
  }
  return false;
}

export function useAppState(): UserState {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function getState(): UserState {
  return state;
}

/* ---- Mutationen ---------------------------------------------------- */

export function setVariant(variantId: VariantId) {
  // Variantenwechsel ändert nur die Tagesbrille, niemals Fortschritt.
  commit({ ...state, variantId });
}

export function setProgress(
  locationId: string,
  patch: Partial<UserState["progress"][string]>,
) {
  const current = state.progress[locationId] ?? { locationId, state: "planned" as const };
  const next = { ...current, ...patch, locationId };
  if (patch.state === "done") next.completedAt = new Date().toISOString();
  if (patch.state && patch.state !== "done") delete next.completedAt;
  commit({ ...state, progress: { ...state.progress, [locationId]: next } });
}

/**
 * Setzt eine eigene Aufenthaltsdauer und merkt sich, dass sie von Hand kommt.
 * Auf 0–1440 begrenzt: Das Schema lässt nicht mehr zu, und ein vertippter Wert
 * wie 999999 würde beim nächsten Laden die Prüfung sprengen.
 */
export function setDuration(locationId: string, minutes: number | null) {
  const clamped =
    minutes === null ? undefined : Math.min(1440, Math.max(0, Math.round(minutes)));
  setProgress(locationId, {
    durationMin: clamped,
    durationSource: minutes === null ? undefined : "manual",
  });
}

/**
 * Gibt einem Ort einen eigenen Anzeigenamen. Der Originalname bleibt erhalten
 * (für die Google-Maps-Suche); leer oder null setzt zurück auf das Original.
 * Gilt für Listen- wie für eigene Orte.
 */
export function setCustomName(locationId: string, name: string | null) {
  const trimmed = name?.trim();
  setProgress(locationId, { customName: trimmed ? trimmed : undefined });
}

export function setPriority(
  locationId: string,
  priority: "must" | "high" | "normal" | "optional" | null,
) {
  setProgress(locationId, { priority: priority ?? undefined });
}

/**
 * Übernimmt KI-Schätzungen für mehrere Orte. Von Hand gesetzte Dauern bleiben
 * unangetastet — was der Nutzer selbst eingestellt hat, gewinnt immer.
 */
export function applyEstimates(
  entries: Array<{
    locationId: string;
    durationMin: number;
    priority?: "must" | "high" | "normal" | "optional";
  }>,
): number {
  const progress = { ...state.progress };
  let applied = 0;
  for (const e of entries) {
    const current = progress[e.locationId] ?? { locationId: e.locationId, state: "planned" as const };
    if (current.durationSource === "manual") continue;
    progress[e.locationId] = {
      ...current,
      durationMin: e.durationMin,
      durationSource: "ai",
      priority: e.priority ?? current.priority,
    };
    applied++;
  }
  commit({ ...state, progress });
  return applied;
}

/** Legt mehrere Orte in einem Schritt auf einen anderen Tag. Für Vorschläge. */
export function moveLocationsToDay(locationIds: string[], blockId: number) {
  const progress = { ...state.progress };
  for (const id of locationIds) {
    const current = progress[id] ?? { locationId: id, state: "planned" as const };
    progress[id] = { ...current, lockedDay: blockId };
  }
  commit({ ...state, progress });
}

/**
 * Legt die Reihenfolge eines Tages von Hand fest (Ziehen oder KI-Vorschlag).
 * Ab jetzt plant die App diesen Tag nicht mehr selbst um.
 */
export function setDayOrder(variantId: VariantId, blockId: number, ids: string[]) {
  commit({ ...state, dayOrder: { ...(state.dayOrder ?? {}), [dayKey(variantId, blockId)]: ids } });
}

/** Gibt einen Tag wieder an die automatische Planung zurück. */
export function clearDayOrder(variantId: VariantId, blockId: number) {
  const dayOrder = { ...(state.dayOrder ?? {}) };
  delete dayOrder[dayKey(variantId, blockId)];
  commit({ ...state, dayOrder });
}

/**
 * Setzt die Losgeh-Zeit eines Tages ("HH:MM"). `null` gibt den Tag an den
 * Standardbeginn zurück (9 Uhr, am Ankunftstag die Zeit nach der Landung).
 */
export function setDayStart(variantId: VariantId, blockId: number, hhmm: string | null) {
  const dayStart = { ...(state.dayStart ?? {}) };
  const k = dayKey(variantId, blockId);
  if (hhmm) dayStart[k] = hhmm;
  else delete dayStart[k];
  commit({ ...state, dayStart });
}

/** Hängt eine Pause hinter ein Ziel des Tages. */
export function addDayBreak(variantId: VariantId, blockId: number, afterId: string, min = 30) {
  const key = dayKey(variantId, blockId);
  const list = state.dayBreaks?.[key] ?? [];
  commit({
    ...state,
    dayBreaks: { ...(state.dayBreaks ?? {}), [key]: [...list, { afterId, min }] },
  });
}

/** Ändert die Länge einer eingetragenen Pause. */
export function setDayBreakMin(variantId: VariantId, blockId: number, index: number, min: number) {
  const key = dayKey(variantId, blockId);
  const list = state.dayBreaks?.[key] ?? [];
  const next = list.map((b, i) => (i === index ? { ...b, min } : b));
  commit({ ...state, dayBreaks: { ...(state.dayBreaks ?? {}), [key]: next } });
}

/** Entfernt eine Pause wieder. */
export function removeDayBreak(variantId: VariantId, blockId: number, index: number) {
  const key = dayKey(variantId, blockId);
  const list = state.dayBreaks?.[key] ?? [];
  const next = list.filter((_, i) => i !== index);
  const dayBreaks = { ...(state.dayBreaks ?? {}) };
  if (next.length > 0) dayBreaks[key] = next;
  else delete dayBreaks[key];
  commit({ ...state, dayBreaks });
}

export function toggleFavorite(locationId: string) {
  const current = state.progress[locationId];
  setProgress(locationId, { favorite: !current?.favorite });
}

export function toggleBooking(id: string) {
  commit({ ...state, bookings: { ...state.bookings, [id]: !state.bookings[id] } });
}

export function setArrivalTime(value: string | null) {
  commit({ ...state, arrivalTime: value });
}

/**
 * Welcher Tagesbaustein in dieser Variante gestrichen wird. Rein anzeigend -
 * loescht nichts. Ein neu gewaehlter Einzel-Streichtag setzt einen laufenden
 * Tausch zurueck, sonst stimmt die Tagesbilanz nicht mehr.
 */
export function setDroppedDay(variantId: VariantId, day: number) {
  commit({
    ...state,
    droppedDay: { ...state.droppedDay, [variantId]: day },
    dayTrade: { ...state.dayTrade, [variantId]: { dropped: [day], added: [] } },
  });
}

/**
 * Setzt den kompletten Tagestausch. `plan.ts` bringt jede Eingabe auf einen
 * gueltigen Stand, deshalb wird hier nichts vorab geprueft - der Nutzer soll
 * zwischenzeitlich auch einen halbfertigen Tausch stehen lassen koennen.
 */
export function setDayTrade(variantId: VariantId, trade: { dropped: number[]; added: number[] }) {
  commit({
    ...state,
    droppedDay: { ...state.droppedDay, [variantId]: trade.dropped[0] ?? state.droppedDay[variantId] },
    dayTrade: { ...state.dayTrade, [variantId]: trade },
  });
}

/**
 * Uebernimmt einen kompletten Tauschvorschlag: Kalender aendern und die Orte,
 * die dadurch Platz bekommen, gleich mitziehen. In einem Commit, damit der
 * Nutzer nie einen Zwischenstand sieht, in dem der neue Tag noch leer ist.
 */
export function applyTrade(
  variantId: VariantId,
  trade: { dropped: number[]; added: number[] },
  moves: Array<{ blockId: number; locationIds: string[] }> = [],
) {
  const progress = { ...state.progress };
  for (const move of moves) {
    for (const id of move.locationIds) {
      const current = progress[id] ?? { locationId: id, state: "planned" as const };
      progress[id] = { ...current, lockedDay: move.blockId };
    }
  }
  commit({
    ...state,
    progress,
    droppedDay: { ...state.droppedDay, [variantId]: trade.dropped[0] ?? state.droppedDay[variantId] },
    dayTrade: { ...state.dayTrade, [variantId]: trade },
  });
}

/** Schaltet einen Zusatzbaustein an oder aus. Das Streichen dazu passiert in der UI. */
export function toggleExtraBlock(variantId: VariantId, day: number) {
  const current = state.dayTrade[variantId] ?? {
    dropped: state.droppedDay[variantId] ? [state.droppedDay[variantId]!] : [],
    added: [],
  };
  const added = current.added.includes(day)
    ? current.added.filter((a) => a !== day)
    : [...current.added, day];
  setDayTrade(variantId, { ...current, added });
}

export function setListStatus(status: UserState["listStatus"]) {
  commit({ ...state, listStatus: status });
}

/** Merkt sich, dass der Nutzer den aktuellen Listenstand gesehen und übernommen hat. */
export function acknowledgeListCount(count: number | null) {
  if (!state.listStatus) return;
  commit({ ...state, listStatus: { ...state.listStatus, acknowledgedCount: count } });
}

export function setFeedUrl(url: string | null) {
  commit({ ...state, feedUrl: url });
}

export function addReviewItems(items: ReviewItem[]) {
  const known = new Set(state.reviewQueue.map((r) => r.id));
  const fresh = items.filter((i) => !known.has(i.id));
  commit({ ...state, reviewQueue: [...state.reviewQueue, ...fresh] });
  return fresh.length;
}

/** Hängt die KI-Schätzung an einen Eintrag der Prüfliste. */
export function setReviewEstimate(id: string, estimate: ReviewItem["estimate"]) {
  commit({
    ...state,
    reviewQueue: state.reviewQueue.map((r) => (r.id === id ? { ...r, estimate } : r)),
  });
}

/**
 * Übernimmt einen geprüften Ort wirklich in den Plan. Vorher wurde nur ein
 * Häkchen gesetzt, ohne dass irgendwo etwas erschien — das war folgenlos.
 */
export function decideReview(id: string, decision: ReviewItem["decision"], day?: number) {
  const item = state.reviewQueue.find((r) => r.id === id);
  const reviewQueue = state.reviewQueue.map((r) =>
    r.id === id ? { ...r, decision, suggestedDay: day ?? r.suggestedDay } : r,
  );

  if (!item || (decision !== "accepted" && decision !== "optional")) {
    commit({ ...state, reviewQueue });
    return;
  }

  const targetDay = day ?? item.suggestedDay;
  const custom: CustomLocation = {
    id: `usr-${item.id.replace(/^rev-/, "").slice(0, 40)}`,
    name: item.name,
    region: item.region,
    category: (item.estimate?.category as CustomLocation["category"]) ?? "view",
    lat: item.lat,
    lng: item.lng,
    durationMin: item.estimate?.durationMin ?? 60,
    priority: decision === "optional" ? "optional" : item.estimate?.priority ?? "normal",
    day: targetDay,
    addedAt: new Date().toISOString(),
    source: "review",
    hint: item.estimate?.reason,
  };

  const exists = state.customLocations.some((c) => c.id === custom.id);
  commit({
    ...state,
    reviewQueue,
    customLocations: exists ? state.customLocations : [...state.customLocations, custom],
  });
}

/** Fügt einen Ort von Hand hinzu. Landet direkt im Plan, nicht in der Prüfliste. */
export function addCustomLocation(
  input: Omit<CustomLocation, "id" | "addedAt" | "source"> & { source?: CustomLocation["source"] },
): string {
  const id = `usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const custom: CustomLocation = {
    ...input,
    id,
    addedAt: new Date().toISOString(),
    source: input.source ?? "manual",
  };
  commit({ ...state, customLocations: [...state.customLocations, custom] });
  return id;
}

export function updateCustomLocation(id: string, patch: Partial<CustomLocation>) {
  commit({
    ...state,
    customLocations: state.customLocations.map((c) => (c.id === id ? { ...c, ...patch } : c)),
  });
}

export function removeCustomLocation(id: string) {
  const progress = { ...state.progress };
  delete progress[id];
  commit({
    ...state,
    progress,
    customLocations: state.customLocations.filter((c) => c.id !== id),
  });
}

export function logSync(entry: SyncLogEntry) {
  commit({ ...state, syncLog: [entry, ...state.syncLog].slice(0, 20) });
}

export function resetAll() {
  commit(empty());
}
