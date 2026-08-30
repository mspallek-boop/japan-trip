/**
 * Quell-Adapter für Ortslisten.
 *
 * Ehrlichkeitsregel aus CLAUDE.md: Es gibt keine stabile offizielle
 * "Saved Lists"-API von Google. Diese App tut deshalb NICHT so, als sei sie
 * live synchron. Der geteilte Listenlink ist als Referenz hinterlegt; echte
 * Aktualisierung läuft über einen expliziten Import (KML/CSV/JSON) oder
 * über eine öffentliche My-Maps-KML-URL, die der Nutzer selbst pflegt.
 *
 * Kein Scraping im Client, kein Login, keine Cookies.
 */

import { parseDms } from "./geo";
import { SEED_LOCATIONS } from "../data/locations";
import type { ReviewItem } from "./schema";

export const SOURCE_LIST_URL = "https://maps.app.goo.gl/tidAQ3nTANt4kbm6A";

export interface ExternalLocation {
  name: string;
  lat: number | null;
  lng: number | null;
  region?: string;
  raw?: string;
}

export interface SyncSourceConfig {
  kind: "seed-json" | "csv-kml-import" | "public-shared-list";
  /** Dateiinhalt bei Import, URL bei Feed */
  payload?: string;
  url?: string;
}

export interface LocationSourceAdapter {
  id: SyncSourceConfig["kind"];
  label: string;
  canHandle(config: SyncSourceConfig): boolean;
  fetchSnapshot(config: SyncSourceConfig): Promise<ExternalLocation[]>;
}

/* ---- 1) Seed ------------------------------------------------------- */

export const seedAdapter: LocationSourceAdapter = {
  id: "seed-json",
  label: "Seed (138 Orte aus CLAUDE.md)",
  canHandle: (c) => c.kind === "seed-json",
  async fetchSnapshot() {
    return SEED_LOCATIONS.map((l) => ({
      name: l.name, lat: l.lat, lng: l.lng, region: l.region,
    }));
  },
};

/* ---- 2) Datei- / URL-Import ---------------------------------------- */

export function parseKml(text: string): ExternalLocation[] {
  const out: ExternalLocation[] = [];
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) return out;
  doc.querySelectorAll("Placemark").forEach((pm) => {
    const name = pm.querySelector("name")?.textContent?.trim();
    if (!name) return;
    const coords = pm.querySelector("Point > coordinates")?.textContent?.trim();
    let lat: number | null = null;
    let lng: number | null = null;
    if (coords) {
      const [lo, la] = coords.split(",").map(Number);
      if (Number.isFinite(la) && Number.isFinite(lo)) { lat = la; lng = lo; }
    }
    if (lat === null) {
      const dms = parseDms(name);
      if (dms) { lat = dms.lat; lng = dms.lng; }
    }
    out.push({ name, lat, lng, raw: "kml" });
  });
  return out;
}

/** Minimaler CSV-Parser inkl. Anführungszeichen. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (c !== "\r") cell += c;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export function parseCsvLocations(text: string): ExternalLocation[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const idxName = head.findIndex((h) => ["name", "title", "titel"].includes(h));
  const idxLat = head.findIndex((h) => ["lat", "latitude", "breitengrad"].includes(h));
  const idxLng = head.findIndex((h) => ["lng", "lon", "long", "longitude", "laengengrad"].includes(h));
  const idxUrl = head.findIndex((h) => h.includes("url"));
  return rows.slice(1).map((r) => {
    const name = (idxName >= 0 ? r[idxName] : r[0])?.trim() ?? "";
    let lat = idxLat >= 0 ? Number(r[idxLat]) : NaN;
    let lng = idxLng >= 0 ? Number(r[idxLng]) : NaN;
    if (!Number.isFinite(lat) && idxUrl >= 0) {
      // Google-URLs enthalten oft "@lat,lng,zoom" oder "?q=lat,lng"
      const m = /[@?q=]\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)/.exec(r[idxUrl] ?? "");
      if (m) { lat = Number(m[1]); lng = Number(m[2]); }
    }
    if (!Number.isFinite(lat)) {
      const dms = parseDms(name);
      if (dms) { lat = dms.lat; lng = dms.lng; }
    }
    return {
      name,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      raw: "csv",
    };
  }).filter((l) => l.name !== "");
}

export function parseJsonLocations(text: string): ExternalLocation[] {
  const data = JSON.parse(text) as unknown;
  // Google Takeout "Saved Places" ist GeoJSON
  if (typeof data === "object" && data !== null && "features" in data) {
    const feats = (data as { features: Array<Record<string, unknown>> }).features;
    return feats.map((f) => {
      const props = (f.properties ?? {}) as Record<string, unknown>;
      const geom = (f.geometry ?? {}) as { coordinates?: number[] };
      const loc = (props.location ?? {}) as Record<string, unknown>;
      const name = String(loc.name ?? props.name ?? props.title ?? "Unbenannt");
      const c = geom.coordinates;
      return {
        name,
        lat: c && Number.isFinite(c[1]) ? c[1] : null,
        lng: c && Number.isFinite(c[0]) ? c[0] : null,
        raw: "takeout-geojson",
      };
    });
  }
  if (Array.isArray(data)) {
    return (data as Array<Record<string, unknown>>).map((d) => ({
      name: String(d.name ?? d.title ?? "Unbenannt"),
      lat: typeof d.lat === "number" ? d.lat : null,
      lng: typeof d.lng === "number" ? d.lng : null,
      raw: "json",
    }));
  }
  return [];
}

export const importAdapter: LocationSourceAdapter = {
  id: "csv-kml-import",
  label: "Import: KML, CSV oder Takeout-JSON",
  canHandle: (c) => c.kind === "csv-kml-import",
  async fetchSnapshot(config) {
    const text = config.payload ?? "";
    const trimmed = text.trimStart();
    if (trimmed.startsWith("<")) return parseKml(text);
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) return parseJsonLocations(text);
    return parseCsvLocations(text);
  },
};

/* ---- 3) Geteilte Google-Liste: was wirklich geht -------------------- */

/**
 * Am 27.08.2026 gegen die echte Liste geprüft:
 *
 * - Der Kurzlink löst sich serverseitig auf, die Listen-ID ist lesbar.
 * - Googles `entitylist/getlist` gibt Name, Emoji, Besitzer, ANZAHL der Orte
 *   und das Änderungsdatum heraus - ohne Login, ohne Schlüssel.
 * - Die einzelnen Orte stehen in keiner serverseitig abrufbaren Antwort. Sie
 *   kommen erst über einen privaten, tokengebundenen RPC im Browser.
 *
 * Deshalb: Der Änderungswächter meldet ehrlich, OB sich etwas geändert hat.
 * Die Inhalte kommen über Import oder über einen echten Feed.
 */

export interface ListStatus {
  name: string | null;
  emoji: string | null;
  owner: string | null;
  count: number | null;
  updatedAt: string | null;
  publicUrl: string;
}

const API = "/api/maps-list";

export class SyncApiUnavailableError extends Error {
  constructor(detail: string) {
    super(detail);
    this.name = "SyncApiUnavailableError";
  }
}

/** Fragt den Zustand der geteilten Liste ab. Holt bewusst keine Ortsdaten. */
export async function checkListStatus(url = SOURCE_LIST_URL): Promise<ListStatus> {
  const res = await fetch(`${API}?check=${encodeURIComponent(url)}`);
  const data = (await res.json().catch(() => null)) as
    | { ok: boolean; meta?: ListStatus; error?: string }
    | null;

  if (!res.ok || !data?.ok || !data.meta) {
    throw new SyncApiUnavailableError(data?.error ?? offlineHint(res.status));
  }
  return data.meta;
}

function offlineHint(status: number): string {
  return status === 404
    ? "Die Serverroute läuft nur auf Netlify, nicht im lokalen Vite-Server."
    : `Abruf fehlgeschlagen (${status}).`;
}

/**
 * Ergebnis eines beliebigen Google-Maps-Links. Die Serverroute löst Kurzlinks
 * auf und ordnet ein, was dahintersteckt.
 */
export interface ResolvedPlace {
  lat: number;
  lng: number;
  name: string | null;
  /** vollständige Adresse bei einem Treffer aus OpenStreetMap */
  display?: string;
  /** woher die Koordinate stammt - im Zweifel muss der Nutzer sie prüfen können */
  source?: "link" | "osm";
}

export type LinkResult =
  | { kind: "saved-list"; meta: ListStatus; note: string }
  | { kind: "my-maps"; body: string; kmlUrl: string }
  | { kind: "place"; place: ResolvedPlace }
  | { kind: "feed"; body: string };

/**
 * Nimmt jeden Google-Maps-Link entgegen - Kurzlink, Listen-Link oder My Maps -
 * und liefert entweder den Listenzustand oder direkt die Inhalte.
 */
export async function resolveLink(url: string): Promise<LinkResult> {
  const res = await fetch(`${API}?link=${encodeURIComponent(url.trim())}`);
  const data = (await res.json().catch(() => null)) as
    | {
        ok: boolean; kind?: string; error?: string; note?: string;
        meta?: ListStatus; body?: string; kmlUrl?: string; place?: ResolvedPlace;
      }
    | null;

  if (!res.ok || !data?.ok) {
    throw new SyncApiUnavailableError(data?.error ?? offlineHint(res.status));
  }
  if (data.kind === "saved-list" && data.meta) {
    return { kind: "saved-list", meta: data.meta, note: data.note ?? "" };
  }
  if (data.kind === "my-maps" && typeof data.body === "string") {
    return { kind: "my-maps", body: data.body, kmlUrl: data.kmlUrl ?? url };
  }
  if (data.kind === "place" && data.place) {
    return { kind: "place", place: data.place };
  }
  if (typeof data.body === "string") return { kind: "feed", body: data.body };
  throw new SyncApiUnavailableError("Der Link ließ sich nicht einordnen.");
}

/**
 * Sucht einen Ort nur über seinen Namen.
 *
 * Der Grund: Ein aus der Google-Maps-App geteilter Link enthält oft gar keine
 * Koordinate. Dann ist der Name der einzige verlässliche Anhaltspunkt - und ein
 * getippter Name ist ohnehin der schnellste Weg, unterwegs etwas nachzutragen.
 */
export async function geocodePlace(query: string): Promise<ResolvedPlace> {
  const res = await fetch(`${API}?geocode=${encodeURIComponent(query.trim())}`);
  const data = (await res.json().catch(() => null)) as
    | { ok: boolean; place?: ResolvedPlace; error?: string }
    | null;

  if (!res.ok || !data?.ok || !data.place) {
    throw new SyncApiUnavailableError(data?.error ?? offlineHint(res.status));
  }
  return data.place;
}

/**
 * Lädt eine öffentliche KML-/CSV-/JSON-Quelle über die Serverroute. Der Umweg
 * ist nötig, weil Google keine CORS-Header setzt - direkt aus dem Browser
 * scheitert jeder solche Abruf.
 */
export async function fetchFeed(url: string): Promise<string> {
  const res = await fetch(`${API}?feed=${encodeURIComponent(url)}`);
  const data = (await res.json().catch(() => null)) as
    | { ok: boolean; body?: string; error?: string }
    | null;

  if (!res.ok || !data?.ok || typeof data.body !== "string") {
    throw new SyncApiUnavailableError(data?.error ?? offlineHint(res.status));
  }
  return data.body;
}

export const feedAdapter: LocationSourceAdapter = {
  id: "public-shared-list",
  label: "Öffentlicher Feed (My-Maps-KML oder CSV)",
  canHandle: (c) => c.kind === "public-shared-list",
  async fetchSnapshot(config) {
    if (!config.url) throw new SyncApiUnavailableError("Keine Feed-URL angegeben.");
    const text = await fetchFeed(config.url);
    return importAdapter.fetchSnapshot({ kind: "csv-kml-import", payload: text });
  },
};

export const ADAPTERS: LocationSourceAdapter[] = [
  seedAdapter, importAdapter, feedAdapter,
];

/* ---- Diff ---------------------------------------------------------- */

export function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[\s　·・.,'"()（）]/g, "");
}

export interface SnapshotDiff {
  added: ExternalLocation[];
  unchanged: ExternalLocation[];
  removedUpstream: Array<{ id: string; name: string }>;
}

/**
 * Vergleicht einen Snapshot mit dem Bestand. Duplikat, wenn Name normalisiert
 * gleich ist ODER die Koordinate weniger als `dupMeters` entfernt liegt.
 * Idempotent: derselbe Snapshot zweimal ergibt beim zweiten Mal 0 neue Orte.
 */
export function diffSnapshot(
  snapshot: ExternalLocation[],
  existing: Array<{ id: string; name: string; lat: number | null; lng: number | null }>,
  dupMeters = 80,
): SnapshotDiff {
  const byName = new Map(existing.map((e) => [normalizeName(e.name), e]));
  const added: ExternalLocation[] = [];
  const unchanged: ExternalLocation[] = [];
  const seen = new Set<string>();

  for (const item of snapshot) {
    const key = normalizeName(item.name);
    let match = byName.get(key);
    if (!match && item.lat !== null && item.lng !== null) {
      match = existing.find((e) => {
        if (e.lat === null || e.lng === null) return false;
        const dLat = (e.lat - item.lat!) * 111_320;
        const dLng = (e.lng - item.lng!) * 111_320 * Math.cos((e.lat * Math.PI) / 180);
        return Math.hypot(dLat, dLng) <= dupMeters;
      });
    }
    if (match) { unchanged.push(item); seen.add(match.id); }
    else added.push(item);
  }

  const removedUpstream = existing
    .filter((e) => !seen.has(e.id))
    .map((e) => ({ id: e.id, name: e.name }));

  return { added, unchanged, removedUpstream };
}

export function toReviewItem(
  item: ExternalLocation,
  source: string,
  suggestion: { day: number | null; score: number; confidence: ReviewItem["confidence"]; reasons: string[] },
): ReviewItem {
  return {
    id: `rev-${normalizeName(item.name).slice(0, 40)}-${Math.abs(hash(item.name))}`,
    name: item.name,
    lat: item.lat,
    lng: item.lng,
    region: item.region ?? "unbekannt",
    source,
    importedAt: new Date().toISOString(),
    suggestedDay: suggestion.day,
    score: suggestion.score,
    confidence: suggestion.confidence,
    reasons: suggestion.reasons,
    decision: "pending",
  };
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
