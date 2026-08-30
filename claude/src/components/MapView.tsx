import { useMemo, useRef, useState } from "react";
import outline from "../data/japan-outline.json";
import { boundsOf, haversineKm, mercator, projector, type Bounds } from "../lib/geo";
import { CATEGORY_GLYPH, type ResolvedLocation } from "../lib/trip";
import type { TransportMode } from "../data/itinerary";

const W = 640;

/**
 * Hoehe folgt dem Seitenverhaeltnis der Bounds, damit ein flacher Tag
 * (z. B. Kyoto Ost-West) keine leeren Raender bekommt.
 */
function heightFor(bounds: Bounds): number {
  const tl = mercator(bounds.maxLat, bounds.minLng);
  const br = mercator(bounds.minLat, bounds.maxLng);
  const ratio = (br.y - tl.y) / (br.x - tl.x);
  return Math.round(Math.max(W * 0.55, Math.min(W * 1.25, W * ratio)));
}

export interface MapRoute {
  mode: TransportMode;
  points: Array<{ lat: number; lng: number }>;
}

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  category: ResolvedLocation["category"];
  state?: "planned" | "next" | "done" | "skipped";
  emphasis?: "normal" | "strong" | "food";
}

const ROUTE_CLASS: Record<TransportMode, string> = {
  shinkansen: "route-shinkansen",
  "limited-express": "route-rail",
  "regional-rail": "route-rail",
  metro: "route-rail",
  car: "route-car",
  ferry: "route-ferry",
  walk: "route-walk",
  airport: "route-rail",
};

/** Ganz Japan, für die Gesamtansicht. */
export const JAPAN_BOUNDS: Bounds = {
  minLat: 30.5, maxLat: 45.8, minLng: 128.5, maxLng: 146.2,
};

interface Props {
  bounds: Bounds;
  routes?: MapRoute[];
  points: MapPoint[];
  onSelect?: (id: string) => void;
  /** aktuelle Position nach ausdrücklicher Freigabe */
  me?: { lat: number; lng: number } | null;
  showLabels?: boolean;
  animate?: boolean;
  height?: number;
}

export function MapView({
  bounds, routes = [], points, onSelect, me, showLabels = true, animate = true, height,
}: Props) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const H = useMemo(() => heightFor(bounds), [bounds]);
  const project = useMemo(() => projector(bounds, W, H, 16), [bounds, H]);

  const land = useMemo(
    () =>
      (outline as number[][][])
        .map((ring) =>
          ring
            .map(([lng, lat]) => {
              const p = project(lat, lng);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(" "),
        ),
    [project],
  );

  // Cluster-Auflösung: bei niedrigem Zoom werden dicht beieinander liegende
  // Punkte zu einem Siegel zusammengefasst. Der geografische Punkt selbst
  // wird dabei NIE verschoben - der Cluster sitzt auf dem ersten Mitglied.
  const clusterRadius = 13 / zoom;
  const clusters = useMemo(() => {
    const placed: Array<{ x: number; y: number; members: MapPoint[] }> = [];
    for (const p of points) {
      const xy = project(p.lat, p.lng);
      const near = placed.find(
        (c) => Math.hypot(c.x - xy.x, c.y - xy.y) < clusterRadius,
      );
      if (near) near.members.push(p);
      else placed.push({ x: xy.x, y: xy.y, members: [p] });
    }
    return placed;
  }, [points, project, clusterRadius]);

  const vw = W / zoom;
  const vh = H / zoom;
  const vx = Math.max(0, Math.min(W - vw, W / 2 - vw / 2 + pan.x));
  const vy = Math.max(0, Math.min(H - vh, H / 2 - vh / 2 + pan.y));

  function onPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (zoom === 1) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  }
  function onPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!drag.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = vw / rect.width;
    setPan({
      x: drag.current.px - (e.clientX - drag.current.x) * scale,
      y: drag.current.py - (e.clientY - drag.current.y) * scale,
    });
  }
  function onPointerUp() { drag.current = null; }

  return (
    <div className="map-wrap" style={height ? { maxHeight: height } : undefined}>
      <svg
        className="map-svg"
        viewBox={`${vx} ${vy} ${vw} ${vh}`}
        role="img"
        aria-label="Karte der Reiseroute mit geografisch korrekten Positionen"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <defs>
          {/* Dezente Dither-Textur, nur auf der Karte */}
          <pattern id="dither" width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="4" fill="transparent" />
            <circle cx="1" cy="1" r="0.4" fill="#a89477" opacity="0.3" />
          </pattern>
        </defs>

        <rect x={0} y={0} width={W} height={H} className="map-sea" />

        {land.map((pts, i) => (
          <polygon key={i} points={pts} className="map-land" />
        ))}

        {/* Dezente Dither-Textur, liegt ueber Land und Meer, nie hinter Fliesstext */}
        <rect x={0} y={0} width={W} height={H} fill="url(#dither)" pointerEvents="none" />

        {routes.map((r, i) => {
          if (r.points.length < 2) return null;
          const d = r.points
            .map((p, j) => {
              const xy = project(p.lat, p.lng);
              return `${j === 0 ? "M" : "L"}${xy.x.toFixed(1)} ${xy.y.toFixed(1)}`;
            })
            .join(" ");
          return (
            <path
              key={i}
              d={d}
              className={`${ROUTE_CLASS[r.mode]}${animate ? " route-draw" : ""}`}
              style={animate ? { animationDelay: `${i * 0.08}s` } : undefined}
            />
          );
        })}

        {clusters.map((c, i) => {
          const head = c.members[0];
          const count = c.members.length;
          const done = c.members.every((m) => m.state === "done");
          const strong = c.members.some((m) => m.emphasis === "strong");
          const food = head.emphasis === "food";
          const r = (strong ? 7.5 : 6) / Math.sqrt(zoom);
          const fill = done ? "var(--vermilion)" : food ? "var(--sakura-soft)" : "var(--paper-2)";
          const stroke = food ? "var(--sakura)" : strong ? "var(--vermilion)" : "var(--indigo)";
          return (
            <g
              key={`${head.id}-${i}`}
              className="map-marker"
              onClick={() => onSelect?.(head.id)}
              role={onSelect ? "button" : undefined}
              tabIndex={onSelect ? 0 : undefined}
              onKeyDown={(e) => { if (e.key === "Enter") onSelect?.(head.id); }}
              aria-label={count > 1 ? `${head.label} und ${count - 1} weitere` : head.label}
            >
              <circle cx={c.x} cy={c.y + 0.8} r={r} fill="rgba(23,22,26,0.13)" />
              <circle cx={c.x} cy={c.y} r={r} fill={fill} stroke={stroke} strokeWidth={1.2 / Math.sqrt(zoom)} />
              <text
                x={c.x} y={c.y + r * 0.36}
                textAnchor="middle"
                fontSize={r * 0.95}
                fill={done ? "#fff" : stroke}
                style={{ pointerEvents: "none", fontWeight: 700 }}
              >
                {count > 1 ? count : CATEGORY_GLYPH[head.category]}
              </text>
              {showLabels && count === 1 && zoom >= 1.6 && (
                <text className="map-label" x={c.x + r + 2} y={c.y + 2.5} fontSize={7 / Math.sqrt(zoom)}>
                  {head.label.length > 22 ? `${head.label.slice(0, 21)}…` : head.label}
                </text>
              )}
            </g>
          );
        })}

        {me && (() => {
          const xy = project(me.lat, me.lng);
          return (
            <g aria-label="Aktuelle Position">
              <circle cx={xy.x} cy={xy.y} r={9 / Math.sqrt(zoom)} fill="var(--vermilion)" opacity={0.18} />
              <circle cx={xy.x} cy={xy.y} r={3.4 / Math.sqrt(zoom)} fill="var(--vermilion)" stroke="#fff" strokeWidth={1.2 / Math.sqrt(zoom)} />
            </g>
          );
        })()}
      </svg>

      <div className="map-controls">
        <button className="btn btn--sm" aria-label="Hineinzoomen"
          onClick={() => setZoom((z) => Math.min(8, +(z * 1.6).toFixed(2)))}>+</button>
        <button className="btn btn--sm" aria-label="Herauszoomen"
          onClick={() => setZoom((z) => Math.max(1, +(z / 1.6).toFixed(2)))}>−</button>
        <button className="btn btn--sm" aria-label="Ansicht zurücksetzen"
          onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>⌖</button>
      </div>
    </div>
  );
}

export function autoBounds(points: Array<{ lat: number; lng: number }>, fallback: Bounds): Bounds {
  if (points.length === 0) return fallback;
  if (points.length === 1) {
    const p = points[0];
    return { minLat: p.lat - 0.05, maxLat: p.lat + 0.05, minLng: p.lng - 0.05, maxLng: p.lng + 0.05 };
  }
  const b = boundsOf(points, 0.03);
  // Mindestausdehnung, damit sehr enge Cluster nicht überzoomen
  const minSpan = 0.06;
  if (b.maxLat - b.minLat < minSpan) {
    const c = (b.maxLat + b.minLat) / 2;
    b.minLat = c - minSpan / 2; b.maxLat = c + minSpan / 2;
  }
  if (b.maxLng - b.minLng < minSpan) {
    const c = (b.maxLng + b.minLng) / 2;
    b.minLng = c - minSpan / 2; b.maxLng = c + minSpan / 2;
  }
  return b;
}

export const MAP_LEGEND: Array<{ label: string; color: string; dash: string }> = [
  { label: "Shinkansen", color: "var(--indigo)", dash: "solid" },
  { label: "Bahn / Limited Express", color: "var(--indigo-soft)", dash: "dashed" },
  { label: "Mietwagen", color: "var(--vermilion)", dash: "dotted" },
  { label: "Fähre", color: "var(--water)", dash: "dashed" },
  { label: "Zu Fuß", color: "var(--ink-3)", dash: "dotted" },
];

/**
 * Ordnet Tagesziele zu einem plausiblen Weg: Start beim ersten Punkt,
 * danach immer das naechstgelegene noch offene Ziel. Das verhindert den
 * Zickzack, den eine reine Prioritaetsreihenfolge auf der Karte erzeugt.
 * Die Koordinaten selbst bleiben unveraendert.
 */
export function nearestNeighbourOrder<T extends { lat: number; lng: number }>(
  points: T[],
): T[] {
  if (points.length < 3) return points;
  const rest = points.slice(1);
  const path = [points[0]];
  while (rest.length > 0) {
    const last = path[path.length - 1];
    let best = 0;
    let bestKm = Infinity;
    for (let i = 0; i < rest.length; i++) {
      const km = haversineKm(last.lat, last.lng, rest[i].lat, rest[i].lng);
      if (km < bestKm) { bestKm = km; best = i; }
    }
    path.push(rest.splice(best, 1)[0]);
  }
  return path;
}
