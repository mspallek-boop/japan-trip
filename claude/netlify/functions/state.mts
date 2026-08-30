/**
 * Geteilter Reisezustand für alle Geräte.
 *
 * Die App speichert lokal (localStorage) und schiebt denselben Zustand hier in
 * einen gemeinsamen Netlify-Blob. Ändert jemand die Aufenthaltsdauer, den
 * Tagestausch, die Reihenfolge oder hakt etwas ab, holen die anderen Geräte den
 * neuen Stand beim nächsten Abgleich. Ein simples "der letzte Schreiber gewinnt"
 * mit Revisionsnummer — bewusst ohne komplexes Merging: die Reise plant eine
 * kleine Gruppe, keine hundert gleichzeitigen Editoren.
 *
 * GET  /api/state        → { ok, rev, updatedAt, state }
 * PUT  /api/state {state} → { ok, rev, updatedAt }
 */

import { getStore } from "@netlify/blobs";

const STORE = "japan-companion";
const KEY = "shared-state";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
    },
  });
}

interface Stored {
  rev: string;
  updatedAt: string;
  state: unknown;
}

export default async (request: Request): Promise<Response> => {
  let store;
  try {
    store = getStore(STORE);
  } catch {
    // Blobs nicht verfügbar (z. B. lokal ohne Netlify-Kontext): ehrlich melden,
    // die App bleibt dann rein lokal.
    return json({ ok: false, configured: false, error: "Speicher nicht verfügbar." }, 503);
  }

  if (request.method === "GET") {
    try {
      const existing = (await store.get(KEY, { type: "json" })) as Stored | null;
      if (!existing) return json({ ok: true, rev: null, updatedAt: null, state: null });
      return json({ ok: true, rev: existing.rev, updatedAt: existing.updatedAt, state: existing.state });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : "Lesen fehlgeschlagen." }, 502);
    }
  }

  if (request.method === "PUT" || request.method === "POST") {
    let body: { state?: unknown };
    try {
      body = (await request.json()) as { state?: unknown };
    } catch {
      return json({ ok: false, error: "Ungültiger Request-Body." }, 400);
    }
    if (!body || typeof body.state !== "object" || body.state === null) {
      return json({ ok: false, error: "Kein Zustand übergeben." }, 400);
    }
    // Der Reisezustand ist klein (Fortschritt, eigene Orte, Notizen). Ein
    // offener Schreib-Endpunkt darf sich aber nicht mit Riesen-Blobs vollmüllen
    // lassen — 1 MB ist großzügig und deckelt Missbrauch.
    if (JSON.stringify(body.state).length > 1_000_000) {
      return json({ ok: false, error: "Zustand zu groß." }, 413);
    }

    const rev = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const updatedAt = new Date().toISOString();
    const record: Stored = { rev, updatedAt, state: body.state };
    try {
      await store.setJSON(KEY, record);
      return json({ ok: true, rev, updatedAt });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : "Schreiben fehlgeschlagen." }, 502);
    }
  }

  return json({ ok: false, error: "Nur GET oder PUT." }, 405);
};

export const config = { path: "/api/state" };
