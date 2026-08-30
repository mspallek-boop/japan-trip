/**
 * Wetter für einen Reisetag.
 *
 * Quelle ist Open-Meteo: kostenlos, ohne Schlüssel, ohne Anmeldung — und
 * entscheidend, weil es **direkt aus dem Browser** abgefragt wird: Es kostet
 * keinen einzigen Netlify-Function-Aufruf. Das ist bei knappem Freikontingent
 * kein Nebenaspekt.
 *
 * Ehrlichkeitsregel wie beim Rest der App: Eine Vorhersage gibt es nur für rund
 * zwei Wochen im Voraus. Vorher wird **nicht** so getan, als wüsste man das
 * Wetter — dann zeigt die App das Klimamittel derselben Kalendertage aus den
 * Vorjahren und sagt auch genau das. Ein Reiseplan, der im August behauptet, am
 * 3. November scheine in Hakone die Sonne, ist eine Lüge mit Nachkommastelle.
 */

import { useEffect, useState } from "react";

const FORECAST_API = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE_API = "https://archive-api.open-meteo.com/v1/archive";

/** So weit reicht die echte Vorhersage. Darüber hinaus gibt es nur Klimawerte. */
export const FORECAST_HORIZON_DAYS = 16;

/** Wie viele Vorjahre in das Klimamittel eingehen. */
const CLIMATE_YEARS = 5;

const CACHE_KEY = "japan-weather-v1";
/** Vorhersagen altern schnell, Klimamittel praktisch nie. */
const TTL_FORECAST_MS = 3 * 60 * 60 * 1000;
const TTL_CLIMATE_MS = 30 * 24 * 60 * 60 * 1000;

export type WeatherKind = "forecast" | "climate";

export interface DayWeather {
  date: string;
  kind: WeatherKind;
  tempMax: number;
  tempMin: number;
  /** WMO-Wettercode; bei Klimamitteln nicht belegt. */
  code: number | null;
  /** Regenwahrscheinlichkeit in Prozent (nur Vorhersage). */
  rainChance: number | null;
  /** Niederschlag in mm — beim Klimamittel der Durchschnitt der Vorjahre. */
  precipitationMm: number | null;
  /** Auf wie vielen Vorjahren das Klimamittel beruht. */
  basedOnYears?: number;
  /** Wann diese Angabe geholt wurde. */
  fetchedAt: string;
}

/**
 * WMO-Wettercodes, zusammengefasst auf das, was man beim Planen braucht.
 * Die volle Tabelle hat über 30 Einträge und unterscheidet Dinge, die für
 * „Regenjacke ja/nein" keinen Unterschied machen.
 */
export function describeCode(code: number | null): { label: string; glyph: string } {
  if (code === null) return { label: "unbekannt", glyph: "·" };
  if (code === 0) return { label: "klar", glyph: "○" };
  if (code <= 2) return { label: "leicht bewölkt", glyph: "◔" };
  if (code === 3) return { label: "bedeckt", glyph: "●" };
  if (code <= 48) return { label: "Nebel", glyph: "≡" };
  if (code <= 57) return { label: "Nieselregen", glyph: "░" };
  if (code <= 67) return { label: "Regen", glyph: "▒" };
  if (code <= 77) return { label: "Schnee", glyph: "✻" };
  if (code <= 82) return { label: "Regenschauer", glyph: "▒" };
  if (code <= 86) return { label: "Schneeschauer", glyph: "✻" };
  return { label: "Gewitter", glyph: "▚" };
}

/** Regnet es an diesem Tag voraussichtlich nennenswert? */
export function isWet(w: DayWeather): boolean {
  if (w.rainChance !== null) return w.rainChance >= 50;
  if (w.precipitationMm !== null) return w.precipitationMm >= 3;
  return false;
}

function daysFromToday(iso: string): number {
  const today = new Date().toISOString().slice(0, 10);
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${iso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Gibt es für diesen Tag schon eine echte Vorhersage? */
export function forecastAvailable(iso: string): boolean {
  const d = daysFromToday(iso);
  return d >= 0 && d <= FORECAST_HORIZON_DAYS;
}

/* ---- Zwischenspeicher ---------------------------------------------- */

type Cache = Record<string, DayWeather>;

function readCache(): Cache {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}") as Cache;
  } catch {
    return {};
  }
}

function writeCache(c: Cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(c));
  } catch {
    /* Speicher voll: dann eben ohne Zwischenspeicher */
  }
}

function cacheKey(iso: string, lat: number, lng: number): string {
  // Auf zwei Nachkommastellen: Wetter unterscheidet sich nicht auf 100 Metern.
  return `${iso}@${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function fresh(entry: DayWeather | undefined): DayWeather | null {
  if (!entry) return null;
  const age = Date.now() - Date.parse(entry.fetchedAt);
  const ttl = entry.kind === "forecast" ? TTL_FORECAST_MS : TTL_CLIMATE_MS;
  return age < ttl ? entry : null;
}

/* ---- Abruf ---------------------------------------------------------- */

async function fetchForecast(iso: string, lat: number, lng: number): Promise<DayWeather | null> {
  const url =
    `${FORECAST_API}?latitude=${lat}&longitude=${lng}` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum` +
    `&timezone=Asia%2FTokyo&start_date=${iso}&end_date=${iso}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const d = (await res.json())?.daily;
  if (!d?.time?.length) return null;
  return {
    date: iso,
    kind: "forecast",
    tempMax: d.temperature_2m_max[0],
    tempMin: d.temperature_2m_min[0],
    code: d.weather_code?.[0] ?? null,
    rainChance: d.precipitation_probability_max?.[0] ?? null,
    precipitationMm: d.precipitation_sum?.[0] ?? null,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Klimamittel: dieselben Kalendertage der letzten Jahre, gemittelt. Bewusst ein
 * Fenster von ±3 Tagen, damit ein einzelner Ausreißer (ein verregneter
 * 21. Oktober 2022) das Bild nicht kippt.
 */
async function fetchClimate(iso: string, lat: number, lng: number): Promise<DayWeather | null> {
  const year = +iso.slice(0, 4);
  const md = iso.slice(5);
  const first = year - CLIMATE_YEARS;
  const last = year - 1;

  const ranges: Array<[string, string]> = [];
  for (let y = first; y <= last; y++) {
    const mid = Date.parse(`${y}-${md}T00:00:00Z`);
    if (Number.isNaN(mid)) continue;
    const from = new Date(mid - 3 * 86_400_000).toISOString().slice(0, 10);
    const to = new Date(mid + 3 * 86_400_000).toISOString().slice(0, 10);
    ranges.push([from, to]);
  }
  if (ranges.length === 0) return null;

  const results = await Promise.all(
    ranges.map(async ([from, to]) => {
      const url =
        `${ARCHIVE_API}?latitude=${lat}&longitude=${lng}` +
        `&start_date=${from}&end_date=${to}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FTokyo`;
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        return (await res.json())?.daily ?? null;
      } catch {
        return null;
      }
    }),
  );

  const maxs: number[] = [], mins: number[] = [], rain: number[] = [];
  let years = 0;
  for (const d of results) {
    if (!d?.time?.length) continue;
    years++;
    for (let i = 0; i < d.time.length; i++) {
      if (typeof d.temperature_2m_max?.[i] === "number") maxs.push(d.temperature_2m_max[i]);
      if (typeof d.temperature_2m_min?.[i] === "number") mins.push(d.temperature_2m_min[i]);
      if (typeof d.precipitation_sum?.[i] === "number") rain.push(d.precipitation_sum[i]);
    }
  }
  if (maxs.length === 0) return null;

  const avg = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  return {
    date: iso,
    kind: "climate",
    tempMax: Math.round(avg(maxs) * 10) / 10,
    tempMin: Math.round(avg(mins) * 10) / 10,
    code: null,
    rainChance: null,
    precipitationMm: Math.round(avg(rain) * 10) / 10,
    basedOnYears: years,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Wetter für einen Tag und Ort. Liefert aus dem Zwischenspeicher, wenn er noch
 * frisch ist; sonst wird geholt. Schlägt der Abruf fehl (offline, Dienst weg),
 * kommt der alte Wert zurück statt nichts — mit seinem ursprünglichen
 * Zeitstempel, damit die Anzeige sagen kann, wie alt er ist.
 */
export async function getWeather(
  iso: string, lat: number, lng: number,
): Promise<DayWeather | null> {
  const cache = readCache();
  const key = cacheKey(iso, lat, lng);
  const cached = cache[key];

  const hit = fresh(cached);
  if (hit) return hit;

  try {
    const next = forecastAvailable(iso)
      ? await fetchForecast(iso, lat, lng)
      : await fetchClimate(iso, lat, lng);
    if (next) {
      cache[key] = next;
      writeCache(cache);
      return next;
    }
  } catch {
    /* offline o. Ä. — unten der alte Stand */
  }
  return cached ?? null;
}

/* ---- Anbindung an React -------------------------------------------- */

export interface WeatherState {
  data: DayWeather | null;
  loading: boolean;
  /** Abruf fehlgeschlagen und auch nichts Altes im Speicher. */
  failed: boolean;
}

/**
 * Holt das Wetter für einen Tag und Ort. Bewusst ohne Bibliothek: ein Abruf,
 * ein Zwischenspeicher, drei Zustände. Wechselt der Tag oder der Ort, während
 * ein Abruf läuft, wird das späte Ergebnis verworfen statt den neuen Tag zu
 * überschreiben.
 */
export function useWeather(iso: string, lat: number | null, lng: number | null): WeatherState {
  const [state, setState] = useState<WeatherState>({ data: null, loading: true, failed: false });

  useEffect(() => {
    if (lat === null || lng === null) {
      setState({ data: null, loading: false, failed: false });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    void getWeather(iso, lat, lng).then((data) => {
      if (!alive) return;
      setState({ data, loading: false, failed: data === null });
    });
    return () => { alive = false; };
  }, [iso, lat, lng]);

  return state;
}
