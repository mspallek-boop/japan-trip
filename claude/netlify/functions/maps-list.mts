/**
 * Serverseitiger Helfer für die Listen-Synchronisierung.
 *
 * Hintergrund, empirisch geprüft am 27.08.2026 gegen die echte Liste:
 *
 * 1. Kurzlinks `maps.app.goo.gl/...` lösen sich serverseitig auf — allerdings nur
 *    mit schlichter Bot-Kennung. Mit Desktop-Chrome-Kennung liefert Google eine
 *    JavaScript-Weiterleitungsseite statt eines 302.
 * 2. Für eine **gespeicherte Liste** gibt `entitylist/getlist` die METADATEN heraus:
 *    Name, Emoji, Besitzer, Anzahl der Einträge, Änderungsdatum. Ohne Login.
 * 3. Die einzelnen ORTE einer gespeicherten Liste stehen in KEINER serverseitig
 *    abrufbaren Antwort. Sie kommen erst im Browser über einen privaten,
 *    tokengebundenen RPC. Den nachzubauen verbietet `CLAUDE.md` zu Recht.
 * 4. Eine **My-Maps-Karte** ist dagegen vollständig als KML abrufbar. Das ist der
 *    einzige Weg zu echten laufenden Inhalts-Updates.
 *
 * Betriebsarten:
 *   ?link=<beliebiger Google-Maps-Link>  -> auflösen, einordnen, passend behandeln
 *   ?check=<Link zur gespeicherten Liste> -> nur Zustand (Anzahl, Änderungsdatum)
 *   ?feed=<direkte KML-/CSV-URL>          -> Rohinhalt laden (umgeht CORS)
 *   ?geocode=<Ortsname>                   -> Koordinaten über OpenStreetMap
 *
 * Nachtrag 28.08.2026 — warum es Koordinaten aus dem Namen braucht:
 *
 * Ein aus der Google-Maps-App geteilter Ort löst sich häufig zu einer URL der
 * Form `/maps/place/<Name>/data=!4m…!1s0x…:0x…` auf. Darin steht die
 * Google-interne Feature-ID, aber **keine** Koordinate: `!3d`/`!4d` liefert nur
 * die Desktop-Variante des Links. Genau daran ist "Ort hinzufügen" gescheitert.
 * Die Seite selbst nachzuladen hilft nicht, ohne JavaScript steht dort nur ein
 * Platzhalter-Kartenausschnitt.
 *
 * Der belastbare Weg ist deshalb: Name aus dem Link ziehen und über Nominatim
 * (OpenStreetMap) geokodieren — frei, ohne Schlüssel, und für benannte Orte in
 * Japan zuverlässig, auch bei japanischer Schreibweise.
 */

import { classifyLink, extractPlace, extractPlaceName } from "../../src/lib/mapslink";

/** Kurzlink-Hosts, die aufgelöst werden dürfen. */
const SHORT_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);

/** Google-Hosts, die direkt angefasst werden dürfen. */
const GOOGLE_HOSTS = new Set([
  "www.google.com",
  "maps.google.com",
  "www.google.de",
  "drive.google.com",
  "docs.google.com",
]);

/** Zusätzliche Hosts, von denen ein roher Feed geladen werden darf. */
const EXTRA_FEED_HOSTS = new Set([
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
]);

const UA_BOT = "curl/8.4.0";
const MAX_FEED_BYTES = 5_000_000;

/**
 * Nominatim verlangt eine aussagekräftige Kennung mit Kontaktmöglichkeit und
 * verbietet Massenabfragen. Beides ist hier erfüllt: eine Anfrage pro von Hand
 * hinzugefügtem Ort.
 */
const UA_GEOCODER = "japan-roadmap-companion/1.0 (https://japancrew26.netlify.app)";

export interface GeocodeHit {
  lat: number;
  lng: number;
  name: string;
  /** vollständige Adresse, damit erkennbar ist, ob der Treffer stimmt */
  display: string;
  /** Herkunft der Koordinate, wird in der App angezeigt */
  source: "link" | "osm";
}

/**
 * Sucht einen Ort bei OpenStreetMap. Bewusst auf Japan eingegrenzt: die Reise
 * findet dort statt, und "Ginza" gibt es auch anderswo.
 */
export async function geocode(query: string): Promise<GeocodeHit | null> {
  const q = query.trim();
  if (q.length < 2) return null;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("accept-language", "de");
  url.searchParams.set("countrycodes", "jp");
  url.searchParams.set("q", q);

  const res = await fetch(url.toString(), {
    headers: { "user-agent": UA_GEOCODER, accept: "application/json" },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as Array<{
    lat?: string; lon?: string; name?: string; display_name?: string;
  }>;
  const hit = data?.[0];
  if (!hit) return null;
  const lat = Number(hit.lat);
  const lng = Number(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat,
    lng,
    name: hit.name?.trim() || q,
    display: hit.display_name ?? "",
    source: "osm",
  };
}

function json(body: unknown, status = 200, maxAge = 300): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": `public, max-age=${maxAge}`,
    },
  });
}

function parseUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}

/** Folgt einem Kurzlink und gibt die Ziel-URL zurück. */
async function expand(url: URL): Promise<URL> {
  if (!SHORT_HOSTS.has(url.hostname)) return url;
  // Bewusst Bot-Kennung: nur damit antwortet Google mit einem echten 302.
  const res = await fetch(url.toString(), {
    redirect: "follow",
    headers: { "user-agent": UA_BOT, "accept-language": "de" },
  });
  return parseUrl(res.url) ?? url;
}

export interface ListMeta {
  listId: string;
  name: string | null;
  emoji: string | null;
  owner: string | null;
  count: number | null;
  createdAt: string | null;
  updatedAt: string | null;
  publicUrl: string;
}

function unixToIso(block: unknown): string | null {
  return Array.isArray(block) && typeof block[0] === "number"
    ? new Date(block[0] * 1000).toISOString()
    : null;
}

/** Liest die Metadaten einer gespeicherten Liste. Keine Ortsdaten. */
async function readMeta(listId: string): Promise<ListMeta | null> {
  const pb = `!1m4!1s${listId}!2e3!3m1!1e1`;
  const res = await fetch(
    `https://www.google.com/maps/preview/entitylist/getlist?hl=de&pb=${pb}`,
    { headers: { "user-agent": UA_BOT, "accept-language": "de" } },
  );
  if (!res.ok) return null;

  // Antwort beginnt mit dem XSSI-Schutzpräfix )]}'
  const text = (await res.text()).replace(/^\)\]\}'\s*/, "");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  const root = Array.isArray(data) ? (data[0] as unknown[]) : null;
  if (!root) return null;

  // Positionen gegen die echte Liste verifiziert:
  // [3] Besitzer, [4] Name, [10] erstellt, [11] geändert, [12] Anzahl, [17] Emoji
  const ownerBlock = root[3] as unknown[] | undefined;
  return {
    listId,
    name: typeof root[4] === "string" ? root[4] : null,
    emoji: typeof root[17] === "string" ? root[17] : null,
    owner: Array.isArray(ownerBlock) && typeof ownerBlock[0] === "string" ? ownerBlock[0] : null,
    count: typeof root[12] === "number" ? root[12] : null,
    createdAt: unixToIso(root[10]),
    updatedAt: unixToIso(root[11]),
    publicUrl: `https://www.google.com/maps/placelists/list/${listId}`,
  };
}

async function loadRaw(url: URL): Promise<{ body: string; contentType: string | null }> {
  const res = await fetch(url.toString(), {
    redirect: "follow",
    headers: { "user-agent": UA_BOT, accept: "*/*" },
  });
  if (!res.ok) throw new Error(`Quelle antwortete mit ${res.status}.`);
  const body = await res.text();
  if (body.length > MAX_FEED_BYTES) throw new Error("Quelle ist zu groß (über 5 MB).");
  return { body, contentType: res.headers.get("content-type") };
}

export default async (request: Request): Promise<Response> => {
  const params = new URL(request.url).searchParams;

  /* ---- Reine Namenssuche, ganz ohne Google-Link ---- */
  const query = params.get("geocode");
  if (query !== null) {
    try {
      const hit = await geocode(query);
      return hit
        ? json({ ok: true, kind: "place", place: hit, query }, 200, 3600)
        : json({ ok: false, error: `Kein Ort in Japan zu „${query}" gefunden.`, query }, 404);
    } catch (err) {
      return json(
        { ok: false, error: err instanceof Error ? err.message : "Suche fehlgeschlagen." },
        502,
      );
    }
  }

  const raw = params.get("link") ?? params.get("check") ?? params.get("feed");
  const mode = params.has("link") ? "link" : params.has("check") ? "check" : "feed";

  if (!raw) {
    return json(
      {
        ok: false,
        error:
          "Erwartet wird ?link=<google-maps-link>, ?check=<link>, ?feed=<url> " +
          "oder ?geocode=<ortsname>.",
      },
      400,
    );
  }

  const input = parseUrl(raw);
  if (!input) return json({ ok: false, error: "Das ist keine gültige URL." }, 400);

  const allowed =
    SHORT_HOSTS.has(input.hostname) ||
    GOOGLE_HOSTS.has(input.hostname) ||
    EXTRA_FEED_HOSTS.has(input.hostname);
  if (!allowed) {
    return json(
      {
        ok: false,
        error:
          `Host ${input.hostname} ist nicht freigegeben. Erlaubt sind Google-Maps-Links ` +
          `sowie ${[...EXTRA_FEED_HOSTS].join(" und ")}.`,
      },
      400,
    );
  }

  try {
    /* ---- Rohabruf für Nicht-Google-Quellen ---- */
    if (EXTRA_FEED_HOSTS.has(input.hostname)) {
      const { body, contentType } = await loadRaw(input);
      return json({ ok: true, kind: "feed", contentType, body, fetchedAt: new Date().toISOString() }, 200, 60);
    }

    const target = await expand(input);
    const { kind, id } = classifyLink(target);

    /* ---- My Maps: vollständig als KML abrufbar ---- */
    if (kind === "my-maps") {
      if (!id) {
        return json(
          {
            ok: false,
            kind,
            error:
              "Das sieht nach My Maps aus, aber die Karten-ID (mid) fehlt im Link. " +
              "In My Maps auf Teilen gehen und den Link mit ?mid=… kopieren.",
            finalUrl: target.toString(),
          },
          422,
        );
      }
      const kmlUrl = new URL(
        `https://www.google.com/maps/d/kml?mid=${encodeURIComponent(id)}&forcekml=1`,
      );
      const { body, contentType } = await loadRaw(kmlUrl);
      return json(
        {
          ok: true,
          kind,
          mid: id,
          kmlUrl: kmlUrl.toString(),
          contentType,
          body,
          fetchedAt: new Date().toISOString(),
        },
        200,
        60,
      );
    }

    /* ---- Einzelner Ort: Koordinaten aus dem Link, sonst über den Namen ---- */
    if (kind === "place") {
      const full = target.toString();
      const fromLink = extractPlace(full);
      if (fromLink) {
        return json({
          ok: true, kind,
          place: { ...fromLink, display: "", source: "link" },
          finalUrl: full,
        });
      }

      // Kein `!3d`/`!4d` im Link: das ist der Normalfall beim Teilen aus der App.
      const name = extractPlaceName(full);
      const hit = name ? await geocode(name) : null;
      if (hit) {
        return json({ ok: true, kind, place: hit, finalUrl: full, query: name });
      }
      return json(
        {
          ok: false,
          kind,
          error: name
            ? `„${name}" war im Link, aber OpenStreetMap kennt darunter keinen Ort in Japan. ` +
              "Trag den Namen unten von Hand ein und such danach."
            : "Der Link enthält weder Koordinaten noch einen Ortsnamen. " +
              "In Google Maps auf Teilen und den vollständigen Link kopieren.",
          query: name,
          finalUrl: full,
        },
        422,
      );
    }

    /* ---- Gespeicherte Liste: nur Zustand, keine Orte ---- */
    if (kind === "saved-list" && id) {
      const meta = await readMeta(id);
      if (!meta) {
        return json({ ok: false, kind, error: "Die Liste antwortete ohne lesbare Metadaten." }, 422);
      }
      return json({
        ok: true,
        kind,
        meta,
        note:
          "Das ist eine gespeicherte Google-Maps-Liste. Google gibt davon serverseitig nur " +
          "den Zustand heraus, nicht die einzelnen Orte. Anzahl und Änderungsdatum zeigen " +
          "zuverlässig, OB ein Import fällig ist. Für die Inhalte brauchst du eine " +
          "My-Maps-Karte oder einen Export.",
      });
    }

    /* ---- Direkte Google-URL, die weder Liste noch My Maps ist ---- */
    if (mode === "feed") {
      const { body, contentType } = await loadRaw(target);
      return json({ ok: true, kind: "feed", contentType, body, fetchedAt: new Date().toISOString() }, 200, 60);
    }

    return json(
      {
        ok: false,
        kind,
        error:
          "Der Link ließ sich weder als gespeicherte Liste noch als My-Maps-Karte einordnen.",
        finalUrl: target.toString(),
      },
      422,
    );
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Abruf fehlgeschlagen." }, 502);
  }
};

export const config = { path: "/api/maps-list" };
