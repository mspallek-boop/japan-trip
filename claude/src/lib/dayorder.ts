/**
 * Reine Reihenfolge-Logik für einen Tag. Bewusst ohne React und ohne Store,
 * damit sowohl das Ziehen (Drag & Drop) als auch das Anwenden eines
 * KI-Vorschlags durch dieselbe, getestete Funktion laufen.
 */

/** Verschiebt ein Element von `from` nach `to`. Gibt eine neue Liste zurück. */
export function arrayMove<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from < 0 || from >= next.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, moved);
  return next;
}

/**
 * Bringt die in `orderedTargets` genannten IDs in genau diese Reihenfolge und
 * setzt den Block an die Stelle des frühesten betroffenen Ziels. Alles andere
 * behält seine relative Ordnung. IDs, die es im Tag nicht gibt, werden
 * ignoriert. Ergebnis ist `null`, wenn weniger als zwei Ziele betroffen sind —
 * dann gäbe es nichts umzuordnen.
 */
export function applyReorder(
  currentIds: readonly string[],
  orderedTargets: readonly string[],
): string[] | null {
  const seen = new Set<string>();
  const targets = orderedTargets.filter(
    (id) => currentIds.includes(id) && !seen.has(id) && seen.add(id),
  );
  if (targets.length < 2) return null;

  const targetSet = new Set(targets);
  const result: string[] = [];
  let inserted = false;
  for (const id of currentIds) {
    if (targetSet.has(id)) {
      if (!inserted) { result.push(...targets); inserted = true; }
      continue;
    }
    result.push(id);
  }
  return result;
}

/**
 * Übersetzt die Ortsnamen eines KI-Vorschlags in IDs des heutigen Tages und
 * berechnet die neue Reihenfolge. `null`, wenn der Vorschlag nichts Anwendbares
 * enthält (keine zwei bekannten Orte).
 */
export function reorderFromNames(
  currentIds: readonly string[],
  targetNames: readonly string[],
  nameToId: Map<string, string>,
): string[] | null {
  const ids = targetNames
    .map((n) => nameToId.get(n.trim().toLowerCase()))
    .filter((id): id is string => typeof id === "string");
  return applyReorder(currentIds, ids);
}
