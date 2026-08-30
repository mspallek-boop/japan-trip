/**
 * Geteilte Synchronisation über `/api/state`.
 *
 * Grundsatz: localStorage bleibt die schnelle, offline-sichere Wahrheit auf dem
 * Gerät. Zusätzlich wird derselbe Zustand in einen gemeinsamen Netlify-Blob
 * geschoben, damit Änderungen (Aufenthaltsdauer, Reihenfolge, Erledigt,
 * Tagestausch, eigene Orte …) für alle gelten.
 *
 * Konfliktregel: bewusst einfach. Ungeschobene lokale Änderungen werden nie von
 * einem Abgleich überschrieben — erst geschoben, dann übernimmt das Gerät einen
 * neueren Fremdstand. Bei echtem Gleichzeitig-Editieren gewinnt der letzte
 * Schreiber. Das reicht für eine kleine Reisegruppe.
 *
 * Fällt die Route weg (lokal, offline, Blobs aus), bleibt die App voll nutzbar —
 * dann eben nur lokal.
 */

import { useEffect, useState } from "react";
import { getState, importState, subscribe } from "./store";

const API = "/api/state";
const REV_KEY = "japan-cloud-rev";

/**
 * Abfragetakt. Ein durchgehend enger Takt wäre bequem, sprengt aber das
 * Netlify-Free-Kontingent: 4 s ergeben 900 Abrufe pro Stunde, bei fünf sichtbaren
 * Stunden am Tag rund 135.000 im Monat — mehr als die 125.000 freien
 * Function-Aufrufe, und das bei einem einzigen Gerät.
 *
 * Deshalb zwei Gänge: Wer gerade gemeinsam plant, hat auch gerade selbst etwas
 * angefasst oder die App eben erst nach vorn geholt. In diesem Fenster wird eng
 * abgefragt, danach fällt der Takt zurück. Das ist dort schnell, wo es zählt,
 * und im Leerlauf sparsam.
 */
const POLL_ACTIVE_MS = 3_000;
const POLL_IDLE_MS = 25_000;
/** So lange nach der letzten eigenen Aktivität bleibt der enge Takt. */
const ACTIVE_WINDOW_MS = 60_000;
const DEBOUNCE_MS = 300;

export type CloudStatus = "off" | "connecting" | "synced" | "local-only";

let started = false;
let localRev: string | null = readRev();
/** Serialisierter Stand, der zuletzt mit der Cloud übereinstimmte. */
let lastSynced = "";
let pushTimer: ReturnType<typeof setTimeout> | undefined;

let status: CloudStatus = "off";
const statusListeners = new Set<(s: CloudStatus) => void>();
let lastSyncAt: string | null = null;

/**
 * „Praktisch leer": kein Fortschritt, keine eigenen Orte, kein Tausch, keine
 * Buchungen, keine Handreihenfolge. Defensiv über rohe Felder, weil der
 * Fremdstand ungeprüft hereinkommt.
 */
export function isTrivial(s: unknown): boolean {
  const o = s as Record<string, unknown> | null;
  const emptyObj = (v: unknown) => !v || typeof v !== "object" || Object.keys(v as object).length === 0;
  const emptyArr = (v: unknown) => !Array.isArray(v) || v.length === 0;
  return (
    emptyObj(o?.progress) &&
    emptyArr(o?.customLocations) &&
    emptyObj(o?.bookings) &&
    emptyArr(o?.reviewQueue) &&
    emptyObj(o?.dayTrade) &&
    emptyObj(o?.dayOrder) &&
    // Losgeh-Zeiten und Pausen sind echte Arbeit. Fehlten sie hier, würde ein
    // Gerät, auf dem NUR sie gesetzt sind, als "leer" gelten und vom
    // Cloud-Default überschrieben.
    emptyObj(o?.dayStart) &&
    emptyObj(o?.dayBreaks)
  );
}

function readRev(): string | null {
  try { return localStorage.getItem(REV_KEY); } catch { return null; }
}
function writeRev(r: string) {
  localRev = r;
  try { localStorage.setItem(REV_KEY, r); } catch { /* egal */ }
}

function setStatus(s: CloudStatus) {
  status = s;
  // Bewusst auch bei unveraendertem Status benachrichtigen: `lastSyncAt` haengt
  // an derselben Anzeige. Sonst steht dort "zuletzt 10:00", waehrend seither
  // erfolgreich synchronisiert wurde.
  statusListeners.forEach((l) => l(s));
}

/** Hat das Gerät lokale Änderungen, die noch nicht in der Cloud stehen? */
function hasUnsynced(): boolean {
  return JSON.stringify(getState()) !== lastSynced;
}

async function push(force = false): Promise<void> {
  const serialized = JSON.stringify(getState());
  if (!force && serialized === lastSynced) return;
  try {
    const res = await fetch(API, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ state: getState() }),
    });
    if (!res.ok) { setStatus("local-only"); return; }
    const data = (await res.json()) as { ok?: boolean; rev?: string };
    if (data?.ok && data.rev) {
      writeRev(data.rev);
      lastSynced = serialized;
      lastSyncAt = new Date().toISOString();
      setStatus("synced");
    }
  } catch {
    setStatus("local-only");
  }
}

/**
 * Erster Abgleich beim Start. Anders als beim laufenden Poll ist hier der
 * gemeinsame Stand maßgeblich: Ein frisch geladenes Gerät sieht seinen lokalen
 * Stand technisch als „ungesichert", ist es aber nicht — es soll den geteilten
 * Stand übernehmen und nicht überschreiben. Nur wenn die Cloud noch leer ist,
 * dient der lokale Stand als Ausgangsbasis.
 */
async function initialSync(): Promise<void> {
  try {
    const res = await fetch(API);
    if (!res.ok) { setStatus("local-only"); return; }
    const data = (await res.json()) as
      | { ok?: boolean; rev?: string | null; updatedAt?: string | null; state?: unknown }
      | null;
    if (!data?.ok) { setStatus("local-only"); return; }

    if (data.rev && data.state) {
      // Schutz vor einem leeren Fremdstand (z. B. ein Gerät, das nur einmal
      // kurz offen war und einen Default hochgeschoben hat): wenn die Cloud
      // praktisch leer ist, lokal aber echte Arbeit steht, wird NICHT
      // überschrieben — der lokale Stand wird die gemeinsame Basis.
      if (isTrivial(data.state) && !isTrivial(getState())) {
        await push(true);
        return;
      }
      const remoteSer = JSON.stringify(data.state);
      const localSer = JSON.stringify(getState());
      const sameRev = String(data.rev) === localRev;

      if (!sameRev && remoteSer !== localSer) {
        if (importState(data.state)) lastSyncAt = data.updatedAt ?? new Date().toISOString();
        lastSynced = JSON.stringify(getState());
        writeRev(String(data.rev));
      } else if (sameRev && remoteSer !== localSer) {
        // Gleiche Revision, aber abweichender lokaler Stand: Das Gerät hat
        // offline weitergearbeitet. Früher wurde das als „synchron" verbucht und
        // die Änderung erreichte nie ein anderes Gerät.
        writeRev(String(data.rev));
        await push(true);
        return;
      } else {
        lastSynced = localSer;
        writeRev(String(data.rev));
      }
      setStatus("synced");
    } else {
      // Cloud noch leer: lokalen Stand als Ausgangsbasis hochladen.
      await push(true);
    }
  } catch {
    setStatus("local-only");
  }
}

async function pull(): Promise<void> {
  // Eigene, noch nicht geschobene Änderungen haben Vorrang: erst hochladen.
  if (hasUnsynced()) { await push(); return; }
  try {
    const res = await fetch(API);
    if (!res.ok) { setStatus("local-only"); return; }
    const data = (await res.json()) as
      | { ok?: boolean; rev?: string | null; updatedAt?: string | null; state?: unknown }
      | null;
    if (!data?.ok) { setStatus("local-only"); return; }

    // Während des Abrufs kann der Nutzer weitergearbeitet haben. Ohne diese
    // zweite Prüfung würde der eben eingetippte Eintrag vom Fremdstand
    // überschrieben — die Prüfung vor dem `await` allein reicht nicht.
    if (hasUnsynced()) { await push(); return; }

    if (data.rev && data.state && String(data.rev) !== localRev) {
      // Neuerer Fremdstand: übernehmen und als synchron merken.
      if (importState(data.state)) {
        lastSynced = JSON.stringify(getState());
        writeRev(String(data.rev));
        lastSyncAt = data.updatedAt ?? new Date().toISOString();
      }
    } else if (!data.rev && !data.state) {
      // Cloud ist noch leer: den lokalen Stand als Ausgangsbasis hochladen.
      await push(true);
      return;
    }
    setStatus("synced");
  } catch {
    setStatus("local-only");
  }
}

/** Startet die Synchronisation genau einmal. Idempotent. */
export function startCloudSync(): void {
  if (started) return;
  started = true;
  setStatus("connecting");

  /** Zeitpunkt der letzten eigenen Aktivität; steuert den Abfragetakt. */
  let lastActivity = Date.now();
  const markActive = () => { lastActivity = Date.now(); };

  // Erststand: den geteilten Stand holen und übernehmen. Solange er läuft, darf
  // der Takt nicht dazwischenfunken und einen alten lokalen Stand hochschieben.
  const ready = initialSync();

  // Jede lokale Änderung wird gebündelt hochgeschoben und hält den engen Takt.
  subscribe(() => {
    markActive();
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => void push(), DEBOUNCE_MS);
  });

  const visible = () =>
    typeof document === "undefined" || document.visibilityState !== "hidden";

  /**
   * Nur ein Abgleich gleichzeitig. Ohne diese Sperre stapelt schnelles Wechseln
   * zwischen Apps beliebig viele parallele Abrufe übereinander — und ein später
   * zurückkehrender alter Abruf könnte einen neueren Stand überschreiben.
   */
  let inFlight: Promise<void> | null = null;
  function syncOnce(): Promise<void> {
    if (inFlight) return inFlight;
    inFlight = (async () => {
      await ready;
      await pull();
    })().finally(() => { inFlight = null; });
    return inFlight;
  }

  // Selbstplanender Takt statt festem Intervall: eng, solange gerade gearbeitet
  // wird, sonst sparsam. Im Hintergrund wird gar nicht abgefragt.
  async function tick() {
    try {
      if (visible()) await syncOnce();
    } catch {
      // Ein einzelner Fehlschlag darf die Kette nicht beenden. Ohne dieses
      // `try` würde der Takt nach einem geworfenen Fehler nie wieder starten
      // und die App wäre für den Rest der Sitzung stumm offline.
      setStatus("local-only");
    } finally {
      const active = Date.now() - lastActivity < ACTIVE_WINDOW_MS;
      setTimeout(() => void tick(), active && visible() ? POLL_ACTIVE_MS : POLL_IDLE_MS);
    }
  }
  setTimeout(() => void tick(), POLL_ACTIVE_MS);

  const wake = () => { markActive(); void syncOnce().catch(() => setStatus("local-only")); };
  window.addEventListener("focus", wake);
  window.addEventListener("online", wake);
  // Beim Zurückkehren in den Vordergrund sofort abgleichen, nicht erst im Takt.
  document.addEventListener("visibilitychange", () => { if (visible()) wake(); });
}

/**
 * Status UND Zeitpunkt des letzten Abgleichs.
 *
 * Der Zeitstempel wird bewusst mit in den React-State gelegt. Nur den Status zu
 * setzen reichte nicht: Bei „synced → synced" verwirft React den identischen
 * Wert und rendert nicht neu — die Anzeige blieb dann auf einer alten Uhrzeit
 * stehen, obwohl längst erfolgreich synchronisiert wurde.
 */
export function useCloudStatus(): { status: CloudStatus; lastSyncAt: string | null } {
  const [snap, setSnap] = useState<{ status: CloudStatus; lastSyncAt: string | null }>(
    () => ({ status, lastSyncAt }),
  );
  useEffect(() => {
    const listener = () => {
      setSnap((prev) =>
        prev.status === status && prev.lastSyncAt === lastSyncAt
          ? prev
          : { status, lastSyncAt },
      );
    };
    statusListeners.add(listener);
    listener();
    return () => { statusListeners.delete(listener); };
  }, []);
  return snap;
}
