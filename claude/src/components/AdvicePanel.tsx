import { useMemo } from "react";
import { buildAdvice } from "../lib/advice";
import { applyTrade, moveLocationsToDay, useAppState } from "../lib/store";
import { Chip } from "./ui";

/**
 * Zeigt erkannte Konflikte und die dazu passenden Umbauten. Jeder Vorschlag ist
 * nachgerechnet; angewendet wird er erst auf Tippen.
 */
export function AdvicePanel({ compact = false }: { compact?: boolean }) {
  const app = useAppState();
  const advice = useMemo(() => buildAdvice(app), [app]);

  if (advice.length === 0) {
    if (compact) return null;
    return (
      <div className="card card--flat">
        <p className="dim" style={{ margin: 0 }}>
          Keine Konflikte. Jeder Tag trägt seine Muss-Ziele.
        </p>
      </div>
    );
  }

  const shown = compact ? advice.slice(0, 2) : advice;

  return (
    <>
      {shown.map((a, i) => {
        if (a.kind === "trade") {
          const o = a.option;
          const moved = o.moves.reduce((sum, m) => sum + m.locationIds.length, 0);
          return (
            <div key={`trade-${i}`} className="advice advice--alert">
              <div className="eyebrow">Die Tage sind falsch verteilt</div>
              <p className="advice__text">
                {o.drops.map((d, j) => (
                  <span key={d.blockId}>
                    {j > 0 && " und "}
                    <strong>{d.label}</strong> füllt nur {Math.round(d.fill * 100)} %
                    {j === o.drops.length - 1 ? " seines Tages" : ""}
                  </span>
                ))}
                {o.addLabel ? (
                  <>
                    . Als <strong>{o.addLabel}</strong> eingesetzt, passen{" "}
                    <strong>{o.fitsAfter - o.fitsBefore} Ziele mehr</strong> in die Reise
                    {moved > 0 && ` (${moved} ziehen sofort um)`}.
                  </>
                ) : (
                  <>
                    . Ohne diesen Tag passen{" "}
                    <strong>{o.fitsAfter - o.fitsBefore} Ziele mehr</strong> in die Reise.
                  </>
                )}
              </p>
              <div className="food__meta">
                <Chip tone="ok">{o.fitsBefore} → {o.fitsAfter} geplant</Chip>
                {o.mustStrandedAfter < o.mustStrandedBefore && (
                  <Chip tone="ok">
                    Muss-Ziele übrig {o.mustStrandedBefore} → {o.mustStrandedAfter}
                  </Chip>
                )}
                {o.addPlace && <Chip tone="indigo">Ein Tag mehr in {o.addPlace}</Chip>}
              </div>
              {o.drops.map((d) => (
                <p key={d.blockId} className="dim" style={{ margin: "8px 0 0" }}>
                  › {d.consequence}
                </p>
              ))}
              <button
                className="btn btn--primary btn--sm"
                style={{ marginTop: 10 }}
                onClick={() => applyTrade(app.variantId, o.trade, o.moves)}
              >
                {o.addLabel ? `Tag nach ${o.addPlace} verlegen` : `${o.drops[0].label} streichen`}
              </button>
            </div>
          );
        }

        if (a.kind === "warning") {
          return (
            <div key={`warn-${a.blockId}`} className="advice advice--alert">
              <div className="eyebrow">
                Tag {a.nr} geht so nicht auf
              </div>
              <p className="advice__text">
                {a.severity === "must" ? (
                  <>
                    <strong>
                      {a.mustCount} {a.mustCount === 1 ? "Muss-Ziel" : "Muss-Ziele"}
                    </strong>{" "}
                    {a.mustCount === 1 ? "passt" : "passen"} an diesem Tag nicht hinein
                    und {a.mustCount === 1 ? "lässt" : "lassen"} sich auf keinen anderen
                    Tag legen.
                  </>
                ) : (
                  <>
                    <strong>{Math.round(a.droppedShare * 100)} % der Ziele</strong> dieses
                    Tages fallen weg — {a.stranded.length} Stück. Das ist kein Tagesplan
                    mehr, sondern eine Wunschliste.
                  </>
                )}
              </p>
              <div className="food__meta">
                {a.stranded.slice(0, 5).map((s) => (
                  <Chip key={s.id} tone={s.priority === "must" ? "red" : "ghost"}>
                    {s.name.length > 26 ? `${s.name.slice(0, 25)}…` : s.name}
                  </Chip>
                ))}
                {a.stranded.length > 5 && (
                  <Chip tone="ghost">und {a.stranded.length - 5} weitere</Chip>
                )}
              </div>
              <p className="dim" style={{ margin: "8px 0 0" }}>
                Möglichkeiten: Aufenthaltsdauer im Ort kürzen, Wichtigkeit senken,
                oder oben eine andere Streichung wählen.
              </p>
            </div>
          );
        }

        return (
          <div key={`move-${a.fromNr}-${a.toNr}`} className="advice">
            <div className="eyebrow" style={{ color: "var(--ink-3)" }}>
              Umbau vorgeschlagen
            </div>
            <p className="advice__text">
              <strong>{a.locationIds.length} Ziele</strong> von Tag {a.fromNr} passen auf
              Tag {a.toNr} ({a.toTitle}), der noch Luft hat.
              {a.mustCount > 0 && ` Darunter ${a.mustCount} Muss-Ziele.`}
            </p>
            <div className="food__meta">
              {a.names.map((n) => (
                <Chip key={n} tone="ghost">
                  {n.length > 26 ? `${n.slice(0, 25)}…` : n}
                </Chip>
              ))}
            </div>
            <button
              className="btn btn--sm"
              style={{ marginTop: 10 }}
              onClick={() => moveLocationsToDay(a.locationIds, a.toBlock)}
            >
              Auf Tag {a.toNr} verschieben
            </button>
          </div>
        );
      })}

      {compact && advice.length > shown.length && (
        <p className="dim" style={{ marginTop: 8 }}>
          {advice.length - shown.length} weitere Hinweise in der Reise-Ansicht.
        </p>
      )}
    </>
  );
}
