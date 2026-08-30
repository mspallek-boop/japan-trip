import { useEffect, useRef, useState, type ReactNode } from "react";
import { arrayMove } from "../lib/dayorder";

/**
 * Umsortieren per ▲▼-Knopf statt Drag.
 *
 * Drag-and-drop ist auf dem iPhone unzuverlässig: Sobald der Finger scrollt oder
 * die Liste beim ersten Tausch neu rendert, bricht die Pointer-Capture ab und
 * die Zeile „klebt". Ein Tipp auf hoch/runter kann das nicht passieren — es
 * funktioniert auf jedem Touchgerät gleich und ist mit dem Daumen sicher zu
 * treffen. Jede Bewegung wird sofort übernommen; die berechneten Zeiten rechnen
 * sich dabei neu.
 */
export function ReorderList({
  ids, onCommit, renderRow,
}: {
  ids: string[];
  onCommit: (ids: string[]) => void;
  /** `controls` sind die ▲▼-Knöpfe für diese Zeile. */
  renderRow: (id: string, controls: ReactNode, moving: boolean) => ReactNode;
}) {
  const [order, setOrder] = useState<string[]>(ids);
  // Kurz hervorheben, welche Zeile sich gerade bewegt hat.
  const [movedId, setMovedId] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Von außen kommende Reihenfolge übernehmen (Variantenwechsel, Sync, KI-Tipp).
  useEffect(() => { setOrder(ids); }, [ids]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);

  function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (to < 0 || to >= order.length) return;
    const id = order[index];
    const next = arrayMove(order, index, to);
    setOrder(next);
    onCommit(next);
    setMovedId(id);
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setMovedId(null), 600);
  }

  return (
    <div>
      {order.map((id, i) => {
        const controls = (
          <div className="reorder-move" role="group" aria-label="Reihenfolge ändern">
            <button
              type="button"
              className="reorder-move__btn"
              aria-label="Nach oben"
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              <span aria-hidden>▲</span>
            </button>
            <button
              type="button"
              className="reorder-move__btn"
              aria-label="Nach unten"
              disabled={i === order.length - 1}
              onClick={() => move(i, 1)}
            >
              <span aria-hidden>▼</span>
            </button>
          </div>
        );
        return (
          <div
            key={id}
            data-rid={id}
            className={`reorder-row${id === movedId ? " reorder-row--moved" : ""}`}
          >
            {renderRow(id, controls, id === movedId)}
          </div>
        );
      })}
    </div>
  );
}
