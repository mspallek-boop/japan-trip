/**
 * Prüft die Antwort der KI-Routenprüfung, bevor sie irgendwo einen Knopf bekommt.
 *
 * Ein Sprachmodell erfindet gelegentlich Baustein-Nummern. Ein Knopf auf einer
 * erfundenen Nummer würde den Kalender zerlegen, deshalb überlebt nur, was in
 * den mitgeschickten Listen wirklich vorkommt. Der Text bleibt in jedem Fall
 * lesbar — er verliert nur seinen Knopf.
 */

export interface RouteTip {
  /**
   * `day-change` = Tag woanders einsetzen, `balance` = Ziele umverteilen,
   * `order` = Reihenfolge der Route, `warning` = Problem ohne fertige Lösung.
   */
  kind: "day-change" | "balance" | "order" | "warning";
  /** Ein bis zwei Sätze, konkret auf diese Reise bezogen */
  text: string;
  /** Baustein, der dafür entfällt */
  dropBlock: number | null;
  /** Zusatztag, der dafür entsteht */
  addBlock: number | null;
  /** betroffene Reisetage, für die Hervorhebung */
  days: number[];
}

export interface TipBounds {
  droppable: number[];
  extras: number[];
  dayNumbers: number[];
}

const KINDS = new Set(["day-change", "balance", "order", "warning"]);
const MAX_TIPS = 4;

export function sanitizeRouteTips(raw: unknown, bounds: TipBounds): RouteTip[] {
  const tips = (raw as { tips?: unknown[] } | null)?.tips;
  if (!Array.isArray(tips)) return [];

  const droppable = new Set(bounds.droppable);
  const extras = new Set(bounds.extras);
  const days = new Set(bounds.dayNumbers);

  return tips
    .flatMap((entry): RouteTip[] => {
      const e = entry as Record<string, unknown>;
      const text = typeof e.text === "string" ? e.text.trim() : "";
      if (text.length < 10 || text.length > 400) return [];

      const drop = Number(e.dropBlock);
      const add = Number(e.addBlock);
      return [{
        kind: typeof e.kind === "string" && KINDS.has(e.kind)
          ? (e.kind as RouteTip["kind"])
          : "balance",
        text,
        dropBlock: droppable.has(drop) ? drop : null,
        addBlock: extras.has(add) ? add : null,
        days: Array.isArray(e.days)
          ? e.days.map(Number).filter((n) => days.has(n)).slice(0, 6)
          : [],
      }];
    })
    // Was man antippen kann, gehört nach oben. Auf dem Handy sieht man drei
    // Karten, und ein Hinweis mit fertigem Tausch ist mehr wert als eine
    // Beobachtung ohne Ausweg.
    .sort((a, b) => Number(b.dropBlock !== null) - Number(a.dropBlock !== null))
    .slice(0, MAX_TIPS);
}
