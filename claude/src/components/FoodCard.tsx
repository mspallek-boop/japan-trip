import { useState } from "react";
import type { FoodSpot } from "../data/food";
import {
  EXCEPTION_LABEL, MEAL_LABEL, ROLE_LABEL, SOURCE_LABEL, VERIFICATION_LABEL,
} from "../data/food";
import { mealWindow, priceLabel, primaryMeal, RESERVATION_LABEL } from "../lib/food";
import { Chip } from "./ui";
import { formatKm } from "../lib/geo";
import { namedMapsUrl } from "../lib/trip";

export function FoodCard({
  spot, role, detourKm,
}: {
  spot: FoodSpot;
  /** Rolle in DIESEM Tagesplan, unabhängig von der allgemeinen Einstufung */
  role: "anchor" | "backup";
  detourKm?: number | null;
}) {
  const [showEvidence, setShowEvidence] = useState(false);
  const meal = primaryMeal(spot);
  const win = mealWindow(meal);
  const fromList = spot.source === "google-maps-list";
  // Nach dem Namen suchen, nicht nach der (oft groben) Koordinate — sonst pinnt
  // Google einen falschen Punkt statt des Lokals. Siehe namedMapsUrl.
  const mapsUrl = namedMapsUrl(spot.name, spot.cityOrArea);

  return (
    <article className={`food${role === "anchor" ? " food--anchor" : ""}${fromList ? " food--list" : ""}`}>
      <div className="between">
        <span
          className="eyebrow"
          style={{ color: role === "anchor" ? "var(--vermilion)" : "var(--ink-3)" }}
        >
          {role === "anchor" ? "Anker" : "Backup"} · {MEAL_LABEL[meal]} · {win.label}
        </span>
        <span className="dim">{priceLabel(spot.priceLevel)}</span>
      </div>

      <div className="food__name" style={{ marginTop: 4 }}>{spot.name}</div>
      <div className="dim">
        {spot.cityOrArea}
        {spot.specialty.length > 0 && ` · ${spot.specialty.join(", ")}`}
      </div>

      <div className="food__meta">
        <Chip tone={fromList ? "red" : spot.source === "lodging-meal" ? "indigo" : "pink"}>
          {SOURCE_LABEL[spot.source]}
        </Chip>

        {spot.exception ? (
          <Chip tone="ghost">{EXCEPTION_LABEL[spot.exception]}</Chip>
        ) : spot.role === "conditional-anchor" ? (
          <Chip tone="warn">{ROLE_LABEL[spot.role]}</Chip>
        ) : null}

        {spot.verificationState === "list-origin" ? (
          <Chip tone="ghost">Öffnungstag in Maps prüfen</Chip>
        ) : (
          <Chip tone="warn">
            {VERIFICATION_LABEL[spot.verificationState]}
            {spot.verifiedAt && ` · Stand ${spot.verifiedAt}`}
          </Chip>
        )}

        <Chip tone={spot.reservation === "required" ? "warn" : "ghost"}>
          {RESERVATION_LABEL[spot.reservation]}
        </Chip>

        {typeof detourKm === "number" && <Chip tone="indigo">{formatKm(detourKm)} entfernt</Chip>}
        {spot.coordPrecision === "area" && <Chip tone="ghost">Position ungefähr</Chip>}
        {spot.lat === null && <Chip tone="warn">Koordinate ungeklärt</Chip>}
      </div>

      {spot.openingHoursNote && (
        <p className="dim" style={{ margin: "8px 0 0" }}>{spot.openingHoursNote}</p>
      )}

      {spot.evidence && (
        <>
          <button
            className="btn btn--sm btn--ghost"
            style={{ marginTop: 8 }}
            onClick={() => setShowEvidence((v) => !v)}
            aria-expanded={showEvidence}
          >
            {showEvidence ? "Beleg ausblenden" : "Warum dieser Ort?"}
          </button>
          {showEvidence && (
            <div className="card card--flat" style={{ marginTop: 8, marginBottom: 0 }}>
              <div className="eyebrow" style={{ color: "var(--ink-3)" }}>
                {spot.evidence.forum}
              </div>
              <p className="dim" style={{ margin: "5px 0 0" }}>{spot.evidence.gist}</p>
              <a
                className="dim"
                href={spot.evidence.url}
                target="_blank"
                rel="noreferrer"
                style={{ display: "inline-block", marginTop: 6 }}
              >
                Diskussion öffnen
              </a>
            </div>
          )}
        </>
      )}

      <div className="goal__actions">
        <a className="btn btn--sm" href={mapsUrl} target="_blank" rel="noreferrer">Google Maps</a>
        {spot.sourceUrl && (
          <a className="btn btn--sm btn--ghost" href={spot.sourceUrl} target="_blank" rel="noreferrer">
            Zeiten erneut prüfen
          </a>
        )}
      </div>
    </article>
  );
}
