/**
 * Den Inhalt der geteilten Karte einlesen — von Hand oder von selbst.
 *
 * Warum das überhaupt eine eigene Datei ist: Der Abgleich lief bisher nur im
 * „Mehr"-Bildschirm, eingebettet in eine Komponente. Damit konnte er nur
 * passieren, wenn jemand daran denkt zu tippen. Für „die Liste bleibt aktuell"
 * muss derselbe Weg auch im Hintergrund laufen — also gehört er hierher, nicht
 * in eine Ansicht.
 *
 * Was hier NICHT passiert: Es wird nichts automatisch in den Plan geschrieben.
 * Neue Orte landen in der Prüfliste. Der Grund steht in `CLAUDE.md`: Ein
 * Reiseplan, der sich unbemerkt selbst umbaut, ist kein Werkzeug mehr.
 */

import {
  ADAPTERS, diffSnapshot, fetchFeed, toReviewItem, type ExternalLocation,
} from "./sync";
import { addReviewItems, acknowledgeListCount, getState, logSync } from "./store";
import { SEED_LOCATIONS } from "../data/locations";
import { resolveLocations } from "./trip";
import { planFor } from "./plan";
import { suggestDay } from "./suggest";

export interface IngestResult {
  /** Wie viele Orte die Quelle insgesamt enthielt */
  read: number;
  /** Wie viele davon neu in die Prüfliste gewandert sind */
  fresh: number;
  /** Seed-Orte, die in der Quelle fehlen — sie werden nie gelöscht */
  missing: number;
  message: string;
}

/**
 * Rohtext einer Quelle (KML, CSV, Takeout-JSON) einlesen, mit dem Seed
 * vergleichen und Neues zur Prüfung legen.
 */
export async function ingestText(text: string, sourceLabel: string): Promise<IngestResult> {
  const app = getState();
  const adapter = ADAPTERS.find((a) => a.id === "csv-kml-import")!;
  const snapshot: ExternalLocation[] = await adapter.fetchSnapshot({
    kind: "csv-kml-import",
    payload: text,
  });

  if (snapshot.length === 0) {
    logSync({
      at: new Date().toISOString(), source: sourceLabel, status: "empty",
      message: "Keine Orte erkannt.", added: 0, changed: 0, removedUpstream: 0,
    });
    return {
      read: 0, fresh: 0, missing: 0,
      message: "Keine Orte erkannt. Erwartet werden KML, CSV oder Takeout-JSON.",
    };
  }

  const plan = planFor(app);
  const all = resolveLocations(app, plan);

  const diff = diffSnapshot(
    snapshot,
    SEED_LOCATIONS.map((l) => ({ id: l.id, name: l.name, lat: l.lat, lng: l.lng })),
  );
  const fresh = addReviewItems(
    diff.added.map((item) => toReviewItem(item, sourceLabel, suggestDay(item, all, app.variantId))),
  );

  logSync({
    at: new Date().toISOString(), source: sourceLabel, status: "ok",
    message: `${snapshot.length} Orte gelesen, ${fresh} neu zur Prüfung.`,
    added: fresh, changed: 0, removedUpstream: diff.removedUpstream.length,
  });
  acknowledgeListCount(getState().listStatus?.count ?? null);

  return {
    read: snapshot.length,
    fresh,
    missing: diff.removedUpstream.length,
    message:
      `${snapshot.length} Orte gelesen. ${fresh} neu zur Prüfung. ` +
      `${diff.removedUpstream.length} Seed-Orte fehlen im Snapshot — sie werden NICHT ` +
      `gelöscht, sondern bleiben erhalten.`,
  };
}

/**
 * Holt die hinterlegte Karte und liest sie ein. Ohne hinterlegte Adresse
 * passiert nichts — dann gibt es schlicht keine Quelle, aus der sich Inhalte
 * abrufen ließen (eine gespeicherte Google-Liste gibt ihre Orte nicht heraus).
 */
export async function syncFeed(): Promise<IngestResult | null> {
  const url = getState().feedUrl;
  if (!url) return null;
  const text = await fetchFeed(url);
  return ingestText(text, "auto-feed");
}
