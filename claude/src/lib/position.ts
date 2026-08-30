/**
 * Standort als durchgehender Zustand, nicht als Einmal-Abfrage.
 *
 * Alle Entfernungen in der App hängen davon ab: "Heute noch machbar",
 * Umwege bei Food-Spots, Sortierung im Ortsbestand und der Punkt auf der Karte.
 * Deshalb wird die Position mit `watchPosition` verfolgt und die einmal
 * erteilte Freigabe lokal gemerkt, damit sie nicht bei jedem Start neu
 * erfragt werden muss.
 */

import { useSyncExternalStore } from "react";

export type PermissionState = "unknown" | "asking" | "granted" | "denied" | "unsupported";

export interface Position {
  lat: number;
  lng: number;
  /** Genauigkeit in Metern */
  accuracy: number;
  at: number;
}

interface PositionStore {
  permission: PermissionState;
  position: Position | null;
  error: string | null;
}

const PREF_KEY = "japan-companion-geo-optin";

let state: PositionStore = {
  permission: "unknown",
  position: null,
  error: null,
};

const listeners = new Set<() => void>();
let watchId: number | null = null;

function emit(next: Partial<PositionStore>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePosition(): PositionStore {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function getPosition(): Position | null {
  return state.position;
}

/** Hat der Nutzer den Standort in einer früheren Sitzung freigegeben? */
export function hasOptedIn(): boolean {
  try {
    return localStorage.getItem(PREF_KEY) === "1";
  } catch {
    return false;
  }
}

function remember(value: boolean) {
  try {
    localStorage.setItem(PREF_KEY, value ? "1" : "0");
  } catch {
    /* Privater Modus: dann wird eben jedes Mal neu gefragt. */
  }
}

/**
 * Startet die Standortverfolgung. Muss aus einer Nutzeraktion heraus
 * aufgerufen werden, sonst blockt iOS Safari die Abfrage.
 */
/**
 * `"geolocation" in navigator` reicht nicht: manche Umgebungen haben die
 * Eigenschaft, aber ohne nutzbares Objekt. Geprüft wird deshalb die Methode.
 */
function geolocationAvailable(): boolean {
  return typeof navigator?.geolocation?.watchPosition === "function";
}

export function startTracking(): void {
  if (!geolocationAvailable()) {
    emit({ permission: "unsupported", error: "Dieses Gerät liefert keinen Standort." });
    return;
  }
  if (watchId !== null) return;

  emit({ permission: "asking", error: null });

  watchId = navigator.geolocation.watchPosition(
    (p) => {
      remember(true);
      emit({
        permission: "granted",
        error: null,
        position: {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          at: p.timestamp,
        },
      });
    },
    (err) => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (err.code === err.PERMISSION_DENIED) {
        remember(false);
        emit({
          permission: "denied",
          error:
            "Standort ist blockiert. In iOS unter Einstellungen → Safari → Standort " +
            "wieder erlauben, dann die Seite neu laden.",
        });
      } else {
        emit({
          permission: "denied",
          error:
            err.code === err.TIMEOUT
              ? "Standort dauert zu lange. Im Freien oder mit aktivem WLAN erneut versuchen."
              : "Standort ist gerade nicht verfügbar.",
        });
      }
    },
    { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
  );
}

export function stopTracking(): void {
  if (watchId !== null) {
    navigator.geolocation?.clearWatch(watchId);
    watchId = null;
  }
  remember(false);
  emit({ permission: "unknown", position: null, error: null });
}

/**
 * Nimmt die Verfolgung nach einem Neuladen automatisch wieder auf, wenn die
 * Freigabe bereits erteilt war. Ohne vorherige Zustimmung passiert nichts.
 */
export async function resumeTracking(): Promise<void> {
  if (!geolocationAvailable()) {
    emit({ permission: "unsupported" });
    return;
  }
  if (!hasOptedIn()) return;

  // Wenn der Browser die Permissions-API kennt, erst den echten Status prüfen.
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    if (status && status.state === "denied") {
      emit({ permission: "denied" });
      return;
    }
  } catch {
    /* Safari kann das teilweise nicht - dann direkt versuchen. */
  }
  startTracking();
}
