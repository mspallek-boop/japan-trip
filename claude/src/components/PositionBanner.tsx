import { startTracking, stopTracking, usePosition } from "../lib/position";
import { formatKm } from "../lib/geo";
import { Chip } from "./ui";

/**
 * Der Standort ist die Grundlage für alle Entfernungen in der App. Deshalb ist
 * er kein versteckter Schalter, sondern ein sichtbarer Zustand mit klarem
 * Grund, warum er gebraucht wird.
 */
export function PositionBanner({ compact = false }: { compact?: boolean }) {
  const { permission, position, error } = usePosition();

  if (position) {
    const age = Math.round((Date.now() - position.at) / 60_000);
    return (
      <div className="row row--wrap" style={{ margin: compact ? "8px 0" : "10px 0 14px" }}>
        <Chip tone="ok">Standort aktiv</Chip>
        <Chip tone="ghost">± {formatKm(position.accuracy / 1000)}</Chip>
        {age > 2 && <Chip tone="ghost">vor {age} min</Chip>}
        {!compact && (
          <button className="btn btn--sm btn--ghost" onClick={stopTracking}>
            Aus
          </button>
        )}
      </div>
    );
  }

  if (permission === "unsupported") {
    return (
      <p className="dim" style={{ margin: "8px 0" }}>
        Dieses Gerät liefert keinen Standort. Entfernungen werden ab dem ersten
        Tagesziel gerechnet.
      </p>
    );
  }

  return (
    <div className={`card${compact ? " card--flat" : " card--accent"}`} style={{ marginTop: 10 }}>
      <div className="between">
        <div className="stack grow">
          <strong style={{ fontSize: 14.5 }}>
            {permission === "denied" ? "Standort ist blockiert" : "Standort einschalten"}
          </strong>
          <span className="dim">
            {permission === "denied"
              ? error ?? "In den Browsereinstellungen wieder erlauben."
              : "Ohne Standort sind alle Entfernungen nur Schätzungen ab dem ersten Tagesziel."}
          </span>
        </div>
        {permission !== "denied" && (
          <button
            className="btn btn--primary btn--sm"
            onClick={startTracking}
            disabled={permission === "asking"}
          >
            {permission === "asking" ? "…" : "Erlauben"}
          </button>
        )}
      </div>
    </div>
  );
}
