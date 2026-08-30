/**
 * Echte Karte mit Straßen, Gebäuden und Beschriftungen.
 *
 * Tiles: OpenFreeMap (OpenStreetMap-Daten, Vektor-Tiles, ohne API-Schlüssel und
 * ohne Nutzungslimit). Über `VITE_MAP_STYLE` austauschbar, falls später ein
 * anderer Anbieter gewünscht ist. Es landet kein Schlüssel im Repository.
 *
 * MapLibre wird bewusst nur hier importiert und vom Router lazy geladen, damit
 * die App-Shell auf dem Handy klein bleibt.
 */

import { useEffect, useRef, useState } from "react";
import maplibregl, { type LngLatBoundsLike, type Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { TransportMode } from "../data/itinerary";
import { CATEGORY_GLYPH } from "../lib/trip";
import type { SeedCategory } from "../data/locations";

export const MAP_STYLE =
  import.meta.env.VITE_MAP_STYLE ?? "https://tiles.openfreemap.org/styles/liberty";

export interface LiveRoute {
  mode: TransportMode;
  points: Array<{ lat: number; lng: number }>;
}

export interface LivePoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  category: SeedCategory;
  state?: "planned" | "next" | "done" | "skipped";
  kind?: "goal" | "food";
  priority?: "must" | "high" | "normal" | "optional";
  /** Reihenfolge innerhalb des Tages, wird im Siegel angezeigt */
  index?: number;
}

const MODE_PAINT: Record<
  TransportMode,
  { color: string; width: number; dash?: number[] }
> = {
  shinkansen: { color: "#23306b", width: 4 },
  "limited-express": { color: "#6b76a8", width: 3.4, dash: [2, 1.4] },
  "regional-rail": { color: "#6b76a8", width: 3.4, dash: [2, 1.4] },
  metro: { color: "#6b76a8", width: 3, dash: [2, 1.4] },
  car: { color: "#e0234e", width: 3.8, dash: [0.6, 1.2] },
  ferry: { color: "#8fb3c4", width: 3.4, dash: [1.6, 1.2] },
  walk: { color: "#8d867e", width: 2.6, dash: [0.5, 1.6] },
  airport: { color: "#6b76a8", width: 3.4, dash: [2, 1.4] },
};

function sealElement(p: LivePoint, onClick: () => void): HTMLElement {
  const el = document.createElement("button");
  el.type = "button";
  el.className =
    `ml-seal ml-seal--${p.kind ?? "goal"}` +
    (p.state === "done" ? " ml-seal--done" : "") +
    (p.priority === "must" ? " ml-seal--must" : "");
  el.setAttribute("aria-label", p.label);
  el.textContent =
    p.state === "done" ? "✓" : p.index !== undefined ? String(p.index) : CATEGORY_GLYPH[p.category];
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return el;
}

interface Props {
  points: LivePoint[];
  routes?: LiveRoute[];
  me?: { lat: number; lng: number; accuracy?: number } | null;
  onSelect?: (id: string) => void;
  /** Höhe in CSS-Pixeln */
  height?: number;
  onUnavailable?: () => void;
}

export default function LiveMap({
  points, routes = [], me, onSelect, height = 420, onUnavailable,
}: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // Die Punkte werden beim Aufbau der Karte noch gebraucht, dürfen sie aber
  // nicht neu erzeugen. Deshalb über eine Ref statt über die Dependencies.
  const latest = useRef(points);
  latest.current = points;
  const latestRoutes = useRef(routes);
  latestRoutes.current = routes;

  /**
   * Rahmen um Ziele UND Routenpunkte. Ohne die Routen läge der Abfahrtsort
   * eines Anreisetags außerhalb des Bildes.
   */
  function boundsOfAll(
    list: LivePoint[],
    lines: LiveRoute[] = [],
  ): LngLatBoundsLike | null {
    const coords = [
      ...list.map((p) => ({ lat: p.lat, lng: p.lng })),
      ...lines.flatMap((r) => r.points),
    ];
    if (coords.length < 2) return null;
    const lats = coords.map((p) => p.lat);
    const lngs = coords.map((p) => p.lng);
    return [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ];
  }

  // Karte einmalig aufbauen
  useEffect(() => {
    if (!holder.current || map.current) return;
    let m: MlMap;
    try {
      m = new maplibregl.Map({
        container: holder.current,
        style: MAP_STYLE,
        center: points.length > 0
          ? [points[0].lng, points[0].lat]
          : [139.7671, 35.6812],
        zoom: points.length > 0 ? 11 : 9,
        attributionControl: false,
        // Auf dem Handy soll ein Finger die Seite scrollen, zwei Finger die Karte.
        cooperativeGestures: true,
      });
    } catch {
      setFailed(true);
      onUnavailable?.();
      return;
    }
    map.current = m;
    m.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    m.addControl(
      new maplibregl.GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
        showAccuracyCircle: true,
      }),
      "bottom-right",
    );
    const settle = () => {
      try {
        // Der Container bekommt seine endgültige Höhe erst durch das Stylesheet.
        // Ohne resize rechnet MapLibre den ersten Ausschnitt auf der alten Größe.
        m.resize();
        const b = boundsOfAll(latest.current, latestRoutes.current);
        if (b) m.fitBounds(b, { padding: 48, maxZoom: 15.5, duration: 0 });
        else if (latest.current.length === 1) {
          m.jumpTo({ center: [latest.current[0].lng, latest.current[0].lat], zoom: 15 });
        }
      } catch {
        /* Ein misslungener Erst-Ausschnitt darf die Karte nicht blockieren. */
      }
      setReady(true);
    };

    m.on("load", settle);
    // Sicherheitsnetz 1: bleibt "load" aus, weil einzelne Tiles hängen, wird die
    // Karte trotzdem freigegeben statt dauerhaft "lädt" anzuzeigen.
    const guard = window.setTimeout(settle, 4000);

    /**
     * Sicherheitsnetz 2: Kommt nach einigen Sekunden immer noch kein
     * Kartenbild - kein Netz, blockierte Tiles, Anbieter down -, wird auf die
     * gespeicherte Umrisskarte umgeschaltet, statt eine leere Fläche zu zeigen.
     */
    const bail = window.setTimeout(() => {
      if (!m.isStyleLoaded()) {
        setFailed(true);
        onUnavailable?.();
      }
    }, 9000);
    m.on("error", (e) => {
      // Fehlende Tiles (offline) dürfen die App nicht kippen.
      if (String(e?.error?.message ?? "").includes("style")) {
        setFailed(true);
        onUnavailable?.();
      }
    });
    return () => {
      window.clearTimeout(guard);
      window.clearTimeout(bail);
      m.remove();
      map.current = null;
    };
    // onUnavailable bewusst nicht in den Deps: die Karte wird nur einmal gebaut.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Routen zeichnen
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;

    const modes = [...new Set(routes.map((r) => r.mode))];
    for (const mode of Object.keys(MODE_PAINT) as TransportMode[]) {
      const id = `route-${mode}`;
      if (m.getLayer(id)) m.removeLayer(id);
      if (m.getSource(id)) m.removeSource(id);
      if (!modes.includes(mode)) continue;

      const paint = MODE_PAINT[mode];
      m.addSource(id, {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: routes
            .filter((r) => r.mode === mode && r.points.length > 1)
            .map((r) => ({
              type: "Feature" as const,
              properties: {},
              geometry: {
                type: "LineString" as const,
                coordinates: r.points.map((p) => [p.lng, p.lat]),
              },
            })),
        },
      });
      m.addLayer({
        id,
        type: "line",
        source: id,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": paint.color,
          "line-width": paint.width,
          "line-opacity": 0.85,
          ...(paint.dash ? { "line-dasharray": paint.dash } : {}),
        },
      });
    }
  }, [routes, ready]);

  /**
   * Stabiler Schlüssel über die tatsächlichen Punkte. Vorher hing der Effekt an
   * der Array-Referenz: bei einem Tagwechsel mit gleich vielen Zielen blieb der
   * alte Ausschnitt stehen, weil React die Änderung nicht bemerkte.
   */
  const pointsKey =
    points.map((p) => `${p.id}:${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join("|") +
    "#" +
    routes.map((r) => `${r.mode}:${r.points.length}:${r.points[0]?.lat.toFixed(3)}`).join(",");

  // Marker setzen und Ausschnitt anpassen
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;

    markers.current.forEach((mk) => mk.remove());
    markers.current = points.map((p) =>
      new maplibregl.Marker({ element: sealElement(p, () => onSelect?.(p.id)) })
        .setLngLat([p.lng, p.lat])
        .addTo(m),
    );

    if (points.length === 0) return;
    if (points.length === 1 && latestRoutes.current.length === 0) {
      m.easeTo({ center: [points[0].lng, points[0].lat], zoom: 15, duration: 400 });
      return;
    }
    const b = boundsOfAll(points, latestRoutes.current);
    if (b) m.fitBounds(b, { padding: 48, maxZoom: 15.5, duration: 600 });
    // Bewusst am Schlüssel statt an der Array-Referenz.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, ready]);

  // Eigene Position
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    if (!me) {
      meMarker.current?.remove();
      meMarker.current = null;
      return;
    }
    if (!meMarker.current) {
      const el = document.createElement("div");
      el.className = "ml-me";
      el.setAttribute("aria-label", "Deine Position");
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
    } else {
      meMarker.current.setLngLat([me.lng, me.lat]);
    }
  }, [me, ready]);

  if (failed) return null;

  return (
    <div className="livemap" style={{ height }}>
      <div ref={holder} className="livemap__canvas" />
      {!ready && <div className="livemap__loading">Karte lädt …</div>}
    </div>
  );
}
