/**
 * Beobachtet die geteilte Google-Maps-Liste im Hintergrund.
 *
 * Der Listenlink ist fest (`SOURCE_LIST_URL`) und die Liste wird laufend
 * gepflegt. Deshalb soll niemand einen Link einfügen müssen: Die App fragt von
 * sich aus den Zustand ab und meldet nur dann etwas, wenn sich die Anzahl
 * gegenüber dem zuletzt bewusst übernommenen Stand geändert hat.
 *
 * Abgefragt werden ausschließlich Metadaten (Anzahl, Änderungsdatum). Das ist
 * genau das, was Google serverseitig herausgibt — mehr behauptet die App nicht.
 */

import { useEffect } from "react";
import { checkListStatus } from "./sync";
import { getState, setListStatus, useAppState } from "./store";
import { syncFeed } from "./feedSync";
import { SEED_LOCATIONS } from "../data/locations";

/** Häufiger als das lohnt sich der Abruf nicht. */
const MIN_INTERVAL_MS = 60 * 60 * 1000;

export interface ListDrift {
  /** Anzahl in der Liste laut letztem Abruf */
  count: number | null;
  /** Differenz zum Stand, den der Nutzer zuletzt übernommen hat */
  delta: number;
  updatedAt: string | null;
  checkedAt: string | null;
}

/**
 * Vergleichsbasis ist der zuletzt bewusst übernommene Stand, sonst der Seed.
 * So verschwindet der Hinweis nach einem Import, statt dauerhaft zu nerven.
 */
export function readDrift(app: ReturnType<typeof getState>): ListDrift {
  const s = app.listStatus;
  const baseline = s?.acknowledgedCount ?? SEED_LOCATIONS.length;
  const count = s?.count ?? null;
  return {
    count,
    delta: count === null ? 0 : count - baseline,
    updatedAt: s?.updatedAt ?? null,
    checkedAt: s?.checkedAt ?? null,
  };
}

export function useListDrift(): ListDrift {
  const app = useAppState();
  return readDrift(app);
}

async function checkOnce(force = false): Promise<void> {
  const s = getState().listStatus;
  if (!force && s) {
    const age = Date.now() - new Date(s.checkedAt).getTime();
    if (Number.isFinite(age) && age < MIN_INTERVAL_MS) return;
  }
  if (!navigator.onLine) return;

  try {
    const meta = await checkListStatus();
    setListStatus({
      count: meta.count,
      updatedAt: meta.updatedAt,
      checkedAt: new Date().toISOString(),
      acknowledgedCount: s?.acknowledgedCount ?? SEED_LOCATIONS.length,
    });
  } catch {
    // Kein Netz, Serverroute lokal nicht da, Google zickt: still bleiben.
    // Der zuletzt bekannte Stand bleibt sichtbar und ist als solcher datiert.
  }

  /**
   * Ist eine My-Maps-Karte hinterlegt, wird auch ihr INHALT geholt, nicht nur
   * die Anzahl. Das ist der eigentliche Punkt: Aus einer gespeicherten
   * Google-Liste gibt es nur Metadaten, aus einer My-Maps-Karte die Orte
   * selbst — und nur damit bleibt der Bestand ohne Handarbeit aktuell.
   *
   * Neue Orte landen in der Prüfliste, nie direkt im Plan.
   */
  if (getState().feedUrl) {
    try {
      await syncFeed();
    } catch {
      // Feed gerade nicht erreichbar: Der Metadaten-Hinweis oben steht weiter,
      // der Nutzer kann jederzeit von Hand abgleichen.
    }
  }
}

/** Prüft beim Start und danach höchstens stündlich, außerdem bei Rückkehr in den Vordergrund. */
export function useListWatch(): void {
  useEffect(() => {
    void checkOnce();
    const onFocus = () => void checkOnce();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, []);
}

export function refreshListStatus(): Promise<void> {
  return checkOnce(true);
}
