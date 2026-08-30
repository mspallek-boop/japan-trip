import { lazy, Suspense, useMemo, useState } from "react";
import { VARIANTS } from "../data/itinerary";
import { planFor, type EffectiveDay } from "../lib/plan";
import { useAppState } from "../lib/store";
import { dayCenter, locationsForDay, resolveLocations } from "../lib/trip";
import { foodPointsForDay } from "../lib/food";
import { hub } from "../data/hubs";
import {
  autoBounds, JAPAN_BOUNDS, MapView, MAP_LEGEND, nearestNeighbourOrder,
  type MapPoint, type MapRoute,
} from "../components/MapView";
import type { LivePoint, LiveRoute } from "../components/LiveMap";
import { Chip, Empty } from "../components/ui";
import { clusterByWalk, spanKm } from "../lib/cluster";
import { formatKm } from "../lib/geo";
import { LocationSheet } from "../components/LocationSheet";
import { formatDate } from "../lib/time";
import { haversineKm } from "../lib/geo";
import { PositionBanner } from "../components/PositionBanner";
import { usePosition } from "../lib/position";

// MapLibre ist groß. Es wird erst geladen, wenn die Kartenansicht wirklich
// geöffnet wird, damit der Start auf dem iPhone schnell bleibt.
const LiveMap = lazy(() => import("../components/LiveMap"));

export function MapViewPage({ initialDay }: { initialDay: number | null }) {
  const app = useAppState();
  const variant = VARIANTS[app.variantId];
  const [mode, setMode] = useState<"overview" | "day">(initialDay ? "day" : "day");
  const [day, setDay] = useState(initialDay ?? 1);
  const [selected, setSelected] = useState<string | null>(null);
  const [showFood, setShowFood] = useState(true);
  const [tilesDown, setTilesDown] = useState(false);
  const { position } = usePosition();

  const effective = useMemo(
    () => planFor(app),
    [app],
  );
  const all = useMemo(() => resolveLocations(app, effective), [app, effective]);
  // Wird ein Baustein gestrichen oder eingetauscht, kann die gemerkte Auswahl
  // ins Leere zeigen. Dann gilt der Tag, der wirklich angezeigt wird.
  const plan: EffectiveDay =
    effective.days.find((d) => d.blockId === day) ?? effective.days[0];
  const activeBlock = plan.blockId;

  /* ---- Gesamtkarte: stilisierte Japan-Kontur, funktioniert offline ---- */

  const overviewRoutes: MapRoute[] = useMemo(
    () =>
      variant.segments
        .filter((s) => s.day !== effective.droppedDay)
        .map((s) => {
          const a = hub(s.from);
          const b = hub(s.to);
          if (!a || !b) return null;
          return { mode: s.mode, points: [a, b] } satisfies MapRoute;
        })
        .filter((r): r is MapRoute => r !== null),
    [variant, effective.droppedDay],
  );

  const overviewPoints: MapPoint[] = useMemo(
    () =>
      effective.days
        .map<MapPoint | null>((d) => {
          const items = locationsForDay(all, d.blockId).filter((l) => l.lat !== null);
          const base = items[0];
          const h = hub(d.overnight ?? "") ?? (base ? { lat: base.lat!, lng: base.lng! } : null);
          if (!h) return null;
          return {
            id: `day-${d.blockId}`,
            lat: h.lat, lng: h.lng,
            label: `${d.nr}. ${d.title}`,
            category: "transport" as const,
            emphasis: "strong" as const,
          };
        })
        .filter((p): p is MapPoint => p !== null),
    [effective, all],
  );

  /* ---- Tageskarte: echte Straßenkarte ---- */

  const dayGoals = locationsForDay(all, activeBlock).filter(
    (l) => l.lat !== null && l.lng !== null,
  );
  const dayFood = showFood ? foodPointsForDay(app.variantId, activeBlock) : [];

  /*
   * Wie weit liegen die Ziele dieses Tages auseinander? Nummerierte Siegel auf
   * einer Karte beantworten das nicht: acht Punkte am Shibuya-Kreuz sehen aus
   * wie acht Stationen quer durch die Stadt. Diese Zeile sagt, was davon ein
   * einziger Spaziergang ist.
   */
  const walkGroups = useMemo(() => {
    const groups = clusterByWalk(
      dayGoals.map((l) => ({ ...l, lat: l.lat!, lng: l.lng! })),
    ).filter((g) => g.length > 1);
    return groups
      .map((g) => ({ count: g.length, spanKm: spanKm(g) }))
      .sort((a, b) => b.count - a.count);
  }, [dayGoals]);
  const singles = dayGoals.length - walkGroups.reduce((s, g) => s + g.count, 0);
  const ordered = useMemo(
    () => nearestNeighbourOrder(dayGoals.map((l) => ({ ...l, lat: l.lat!, lng: l.lng! }))),
    [dayGoals],
  );

  const livePoints: LivePoint[] = [
    ...ordered.map((l, i) => ({
      id: l.id, lat: l.lat, lng: l.lng, label: l.name,
      category: l.category, state: l.state, priority: l.priority,
      kind: "goal" as const, index: i + 1,
    })),
    ...dayFood.map((f) => ({
      id: f.spot.id, lat: f.spot.lat!, lng: f.spot.lng!, label: f.spot.name,
      category: "food" as const, kind: "food" as const,
    })),
  ];

  /**
   * Zwischen den Zielen eines Tages wird KEINE Linie gezeichnet. Es gibt kein
   * Routing, eine Gerade wäre eine Luftlinie und würde einen Weg vortäuschen,
   * den es nicht gibt. Die Reihenfolge steht in den nummerierten Siegeln.
   *
   * Gezeichnet wird nur die echte Ortsveränderung: die Anreise vom Standort des
   * Vortages. Sie erklärt, warum die Karte an einem anderen Ort steht, und ist
   * bei über 25 km eine sinnvolle schematische Aussage.
   */
  const arrival = useMemo<LiveRoute[]>(() => {
    const idx = effective.days.findIndex((d) => d.blockId === activeBlock);
    if (idx < 1) return [];
    const from = hub(effective.days[idx - 1].overnight ?? "");
    const to = hub(effective.days[idx].overnight ?? "") ?? dayCenter(all, day);
    if (!from || !to) return [];
    if (haversineKm(from.lat, from.lng, to.lat, to.lng) < 25) return [];

    // Verkehrsmittel des Tages mit der längsten Strecke bestimmt die Darstellung.
    const main = [...variant.segments.filter((s) => s.day === day)]
      .sort((a, b) => (b.durationMin ?? 0) - (a.durationMin ?? 0))[0];
    return [{ mode: main?.mode ?? "regional-rail", points: [from, to] }];
  }, [effective, day, variant, all]);

  const liveRoutes: LiveRoute[] = arrival;

  // Offline-Ersatz: dieselben Punkte auf der Natural-Earth-Kontur
  const fallbackBounds = autoBounds(
    [...livePoints, ...liveRoutes.flatMap((r) => r.points)],
    JAPAN_BOUNDS,
  );
  const fallbackPoints: MapPoint[] = livePoints.map((p) => ({
    id: p.id, lat: p.lat, lng: p.lng, label: p.label,
    category: p.category, state: p.state,
    emphasis: p.kind === "food" ? "food" : p.priority === "must" ? "strong" : "normal",
  }));

  const selectedLoc = selected ? all.find((l) => l.id === selected) ?? null : null;

  return (
    <div className="page">
      <div className="between" style={{ marginTop: 16 }}>
        <div className="eyebrow">Karte</div>
        <div className="row">
          <Chip tone={mode === "day" ? "red" : "ghost"} onClick={() => setMode("day")}>Tag</Chip>
          <Chip tone={mode === "overview" ? "red" : "ghost"} onClick={() => setMode("overview")}>
            Gesamt
          </Chip>
        </div>
      </div>

      {mode === "overview" ? (
        <>
          <h1 className="h1">Ganz Japan</h1>
          <p className="muted" style={{ margin: "2px 0 12px" }}>
            Die Route im Überblick. Jeder Knoten sitzt auf seiner echten Position.
          </p>
          <MapView bounds={JAPAN_BOUNDS} routes={overviewRoutes} points={overviewPoints} showLabels />
          <div className="legend">
            {MAP_LEGEND.map((l) => (
              <span key={l.label}>
                <i style={{ borderTopColor: l.color, borderTopStyle: l.dash as "solid" }} />
                {l.label}
              </span>
            ))}
          </div>
          <p className="dim" style={{ marginTop: 12 }}>
            Diese Übersicht ist bewusst stilisiert und funktioniert ohne Netz.
            Für Straßen und Gebäude auf <strong>Tag</strong> wechseln.
          </p>
        </>
      ) : (
        <>
          <h1 className="h1">Tag {plan.nr}: {plan.title}</h1>
          <p className="muted" style={{ margin: "2px 0 10px" }}>
            {formatDate(plan.date)} · {plan.region}
          </p>

          <div className="filters">
            {effective.days.map((d) => (
              <Chip
                key={d.blockId}
                tone={d.blockId === activeBlock ? "red" : "ghost"}
                onClick={() => setDay(d.blockId)}
              >
                {d.nr}
              </Chip>
            ))}
          </div>

          <PositionBanner compact />

          {arrival.length > 0 && (
            <p className="dim" style={{ margin: "0 0 8px" }}>
              Die Linie zeigt die Anreise von {effective.days[effective.days.findIndex((d) => d.blockId === activeBlock) - 1]?.overnight}.
            </p>
          )}

          {livePoints.length === 0 ? (
            <Empty>Für diesen Tag liegen keine Koordinaten vor. Der Tag ist reiner Transport.</Empty>
          ) : tilesDown ? (
            <>
              <div className="card card--flat">
                <p className="dim" style={{ margin: 0 }}>
                  Die Straßenkarte ließ sich nicht laden. Solange ohne Netz gearbeitet wird,
                  zeigt die App die gespeicherte Umrisskarte.
                </p>
              </div>
              <MapView
                bounds={fallbackBounds}
                points={fallbackPoints}
                onSelect={(id) => id.startsWith("loc-") && setSelected(id)}
                me={position}
              />
            </>
          ) : (
            <Suspense
              fallback={<div className="livemap livemap--placeholder">Karte lädt …</div>}
            >
              <LiveMap
                points={livePoints}
                routes={liveRoutes}
                me={position}
                onSelect={(id) => id.startsWith("loc-") && setSelected(id)}
                onUnavailable={() => setTilesDown(true)}
                height={Math.round(Math.min(620, Math.max(420, window.innerHeight * 0.58)))}
              />
            </Suspense>
          )}

          <div className="row row--wrap" style={{ marginTop: 10 }}>
            <Chip tone={showFood ? "pink" : "ghost"} onClick={() => setShowFood((v) => !v)}>
              Essen {showFood ? "an" : "aus"}
            </Chip>
            <Chip tone="ghost">{ordered.length} Ziele in Reihenfolge</Chip>
          </div>

          {dayGoals.length > 1 && (
            <p className="dim" style={{ marginTop: 8 }}>
              {walkGroups.length === 0 ? (
                <>Kein Ziel liegt fußläufig neben einem anderen — jedes braucht eine eigene Anfahrt.</>
              ) : (
                <>
                  {walkGroups.length === 1 ? "Eine Fußgruppe" : `${walkGroups.length} Fußgruppen`}
                  {": "}
                  {walkGroups
                    .map((g) => `${g.count} Ziele in ${formatKm(g.spanKm)}`)
                    .join(", ")}
                  {singles > 0 && ` · ${singles} einzeln stehende Ziele`}
                  .
                </>
              )}
            </p>
          )}

          <p className="dim" style={{ marginTop: 12 }}>
            Kartendaten von OpenStreetMap über OpenFreeMap. Zum Zoomen zwei Finger benutzen,
            damit die Seite weiter scrollbar bleibt. Kein API-Schlüssel, kein Tracking.
          </p>
        </>
      )}

      {selectedLoc && (
        <LocationSheet loc={selectedLoc} variantId={app.variantId} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
